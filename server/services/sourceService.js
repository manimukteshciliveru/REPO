const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const officeParser = require('officeparser');
const cacheManager = require('../utils/cacheManager');
const { generateAssetCacheKey } = require('../utils/cacheHash');

/**
 * Source Processing Service with Namespaced Asset Caching
 */
class SourceService {
  /**
   * Extract text from a file with L1/L2 asset caching
   */
  async extractTextFromFile(filePath, reqId = 'default') {
    try {
      await fs.promises.access(filePath);
    } catch (_) {
      throw new Error(`Source file not found: ${filePath}`);
    }
    const stats = await fs.promises.stat(filePath);
    const fileBuffer = await fs.promises.readFile(filePath);
    const mimeType = path.extname(filePath).toLowerCase();

    // 1. Generate Namespaced Asset Cache Key: asset:${fileHash}
    const cacheKey = generateAssetCacheKey(fileBuffer, stats.size, mimeType);

    // 2. Fetch using Cache Read Priority & Singleflight Request Coalescing
    return await cacheManager.fetchCoalesced(cacheKey, async () => {
      const startTime = Date.now();
      let extractedText = '';

      if (mimeType === '.pdf') {
        try {
          const PdfMultimodalExtractor = require('../engine/documentRouter/pdfMultimodalExtractor');
          const docModel = await PdfMultimodalExtractor.extract(fileBuffer, { filename: path.basename(filePath) });
          extractedText = docModel.toUnifiedText();
        } catch (pdfErr) {
          console.warn(`⚠️ [SourceService] PdfMultimodalExtractor notice: ${pdfErr.message}. Falling back to default pdfParse.`);
          const data = await pdfParse(fileBuffer);
          extractedText = data.text;
        }
      } else if (mimeType === '.docx') {
        const result = await mammoth.extractRawText({ buffer: fileBuffer });
        extractedText = result.value;
      } else if (['.pptx', '.xlsx', '.ppt'].includes(mimeType)) {
        extractedText = await new Promise((resolve, reject) => {
          officeParser.parseOffice(filePath, (data, err) => {
            if (err) return reject(err);
            if (data && Array.isArray(data.content) && data.content.some(item => item.type === 'slide')) {
              // Preserve slide boundaries directly from parser AST
              const slideBlocks = data.content
                .filter(item => item.type === 'slide')
                .map((slide, idx) => {
                  const texts = [];
                  function extract(n) {
                    if (!n) return;
                    if (n.text) texts.push(n.text);
                    if (Array.isArray(n.children)) n.children.forEach(extract);
                  }
                  extract(slide);
                  const unique = [...new Set(texts)];
                  return `--- Slide ${idx + 1} ---\n${unique.join('\n')}`;
                });
              if (slideBlocks.length > 0) {
                return resolve(slideBlocks.join('\n\n'));
              }
            }
            resolve(typeof data === 'string' ? data : (typeof data?.toText === 'function' ? data.toText() : JSON.stringify(data)));
          });
        });
      } else {
        extractedText = fileBuffer.toString('utf8');
      }

      const processingTimeMs = Date.now() - startTime;

      if (extractedText && extractedText.trim().length > 10) {
        // Cache write on success
        cacheManager.set(cacheKey, extractedText, {
          measuredProcessingTimeMs: processingTimeMs,
          qualityScore: 1.0,
          category: 'asset'
        }, reqId);
      }

      return extractedText;
    }, reqId);
  }
}

module.exports = new SourceService();
