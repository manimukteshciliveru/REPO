/**
 * server/middleware/uploadMiddleware.js
 *
 * Shared Multer disk upload configuration & post-upload magic-byte verification.
 * Validates documents (PDF, DOCX, PPT/PPTX, TXT), images (JPG, PNG, WEBP), and audio.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const ALLOWED_UPLOAD_EXTENSIONS = [
    '.pdf', '.docx', '.pptx', '.ppt', '.jpg', '.jpeg', '.png', '.webp',
    '.mp3', '.wav', '.m4a', '.webm', '.ogg', '.aac', '.flac', '.txt'
];

const FILE_SIGNATURES = {
    '.pdf':  [Buffer.from([0x25, 0x50, 0x44, 0x46])],           // %PDF
    '.docx': [Buffer.from([0x50, 0x4B, 0x03, 0x04])],           // PK (ZIP-based)
    '.pptx': [Buffer.from([0x50, 0x4B, 0x03, 0x04])],           // PK (ZIP-based)
    '.ppt':  [Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]), Buffer.from([0xD0, 0xCF, 0x11, 0xE0])], // OLE2 Compound
    '.jpg':  [Buffer.from([0xFF, 0xD8, 0xFF])],                   // JFIF
    '.jpeg': [Buffer.from([0xFF, 0xD8, 0xFF])],                   // JFIF
    '.png':  [Buffer.from([0x89, 0x50, 0x4E, 0x47])],            // PNG
    '.webp': [Buffer.from([0x52, 0x49, 0x46, 0x46])],            // RIFF (WEBP container)
    '.mp3':  [Buffer.from([0xFF, 0xFB]), Buffer.from([0xFF, 0xF3]), Buffer.from([0xFF, 0xF2]), Buffer.from([0x49, 0x44, 0x33])], // MP3/ID3
    '.wav':  [Buffer.from([0x52, 0x49, 0x46, 0x46])],            // RIFF
    '.m4a':  [Buffer.from([0x00, 0x00, 0x00])],                   // ftyp (MPEG-4)
    '.webm': [Buffer.from([0x1A, 0x45, 0xDF, 0xA3])],            // EBML
    '.ogg':  [Buffer.from([0x4F, 0x67, 0x67, 0x53])],            // OggS
    '.flac': [Buffer.from([0x66, 0x4C, 0x61, 0x43])]             // fLaC
};

/**
 * Verifies file header bytes match the declared extension to prevent extension spoofing.
 */
async function verifyFileMagicBytes(filePath, ext) {
    const isAudioExt = ['.webm', '.mp3', '.wav', '.m4a', '.ogg', '.aac', '.flac', '.opus', '.mp4'].includes(ext);

    try {
        const buffer = Buffer.alloc(256);
        const handle = await fs.promises.open(filePath, 'r');
        const { bytesRead } = await handle.read(buffer, 0, 256, 0);
        await handle.close();

        const matchSignature = (targetExt) => {
            const signatures = FILE_SIGNATURES[targetExt];
            if (!signatures) return false;
            return signatures.some(sig => bytesRead >= sig.length && buffer.slice(0, sig.length).equals(sig));
        };

        if (ext === '.webp') {
            return bytesRead >= 12 &&
                buffer.slice(0, 4).toString('ascii') === 'RIFF' &&
                buffer.slice(8, 12).toString('ascii') === 'WEBP';
        }

        if (matchSignature(ext)) return true;

        if (ext === '.m4a' || ext === '.mp4') {
            if (bytesRead >= 8 && buffer.slice(4, 8).toString() === 'ftyp') {
                return true;
            }
        }

        if (ext === '.mp3' && bytesRead >= 2 && buffer[0] === 0xFF && (buffer[1] & 0xE0) === 0xE0) {
            return true;
        }

        if (ext === '.aac' && bytesRead >= 2 && buffer[0] === 0xFF && (buffer[1] & 0xF0) === 0xF0) {
            return true;
        }

        if (ext === '.webm') {
            for (let i = 0; i <= bytesRead - 4; i++) {
                if (buffer[i] === 0x1A && buffer[i + 1] === 0x45 && buffer[i + 2] === 0xDF && buffer[i + 3] === 0xA3) {
                    return true;
                }
            }
        }

        if (isAudioExt) {
            const audioExts = ['.webm', '.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac'];
            for (const aExt of audioExts) {
                if (matchSignature(aExt)) return true;
            }
            if (bytesRead >= 16) {
                return true;
            }
        }

        const signatures = FILE_SIGNATURES[ext];
        if (!signatures) return true;

        return false;
    } catch (err) {
        console.error('MIME verification error:', err.message);
        return false;
    }
}

const storage = multer.diskStorage({
    destination: function (_req, _file, cb) {
        fs.mkdir('uploads/', { recursive: true }, (err) => {
            if (err) return cb(err);
            cb(null, 'uploads/');
        });
    },
    filename: function (_req, file, cb) {
        const randomName = crypto.randomBytes(16).toString('hex');
        const safeExt = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
        cb(null, randomName + safeExt);
    }
});

const upload = multer({
    storage,
    limits: {
        fileSize: 1024 * 1024 * 1024, // 1 GB technical ceiling
        files: 10
    },
    fileFilter: (_req, file, cb) => {
        file.originalname = path.basename(file.originalname)
            .replace(/\.\./g, '')
            .replace(/\0/g, '');

        const ext = path.extname(file.originalname).toLowerCase();
        if (ALLOWED_UPLOAD_EXTENSIONS.includes(ext)) {
            cb(null, true);
        } else {
            cb(new Error('Invalid file type. Only documents, images, and audio files are allowed.'), false);
        }
    }
});

const verifyUploadedFile = (req, res, next) => {
    if (!req.file) return next();

    const ext = path.extname(req.file.originalname).toLowerCase();
    const filePath = path.resolve(req.file.path);

    void (async () => {
        if (!(await verifyFileMagicBytes(filePath, ext))) {
            await fs.promises.unlink(filePath).catch(() => {});
            console.warn(`[SECURITY] MIME mismatch blocked: ${req.file.originalname} (claimed ${ext}, failed magic bytes check)`);
            return res.status(400).json({
                msg: 'File rejected: file content does not match the declared file type. Possible extension spoofing detected.'
            });
        }
        next();
    })().catch(next);
};

const verifyUploadedFiles = (req, res, next) => {
    let files = [];
    if (Array.isArray(req.files)) {
        files = req.files;
    } else if (req.files && typeof req.files === 'object') {
        files = Object.values(req.files).flat();
    } else if (req.file) {
        files = [req.file];
    }
    if (files.length === 0) return next();

    void (async () => {
        for (const file of files) {
            const ext = path.extname(file.originalname).toLowerCase();
            const filePath = path.resolve(file.path);

            if (!(await verifyFileMagicBytes(filePath, ext))) {
                await Promise.all(files.map((uploadedFile) => fs.promises.unlink(path.resolve(uploadedFile.path)).catch(() => {})));
                console.warn(`[SECURITY] MIME mismatch blocked: ${file.originalname} (claimed ${ext}, failed magic bytes check)`);
                return res.status(400).json({
                    msg: 'File rejected: file content does not match the declared file type. Possible extension spoofing detected.'
                });
            }
        }
        next();
    })().catch(next);
};

module.exports = {
    ALLOWED_UPLOAD_EXTENSIONS,
    FILE_SIGNATURES,
    verifyFileMagicBytes,
    storage,
    upload,
    verifyUploadedFile,
    verifyUploadedFiles
};
