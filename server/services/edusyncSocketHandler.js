/**
 * server/services/edusyncSocketHandler.js
 * 
 * Real-time Classroom Broadcast & Synchronized Lecture Hall for EduSync.
 * Enables teachers to project an EduSync lecture and mirror stage advances,
 * whiteboard sketches, and student doubts to connected student screens.
 */

'use strict';

// Active in-memory broadcast rooms: pin -> broadcastState
const activeBroadcastRooms = new Map();

function generateBroadcastPin() {
    let pin;
    let attempts = 0;
    do {
        pin = Math.floor(100000 + Math.random() * 900000).toString();
        attempts++;
    } while (activeBroadcastRooms.has(pin) && attempts < 100);
    return pin;
}

function registerEduSyncSocketHandlers(io, socket) {
    // 1. TEACHER: Start Classroom Broadcast
    socket.on('edusync_create_broadcast', ({ sessionId, topic, stageIndex = 0, teacherName = 'Instructor' } = {}, callback) => {
        try {
            const pin = generateBroadcastPin();
            const roomName = `edusync_broadcast_${pin}`;

            socket.join(roomName);

            const roomData = {
                pin,
                roomName,
                teacherSocketId: socket.id,
                teacherName,
                sessionId,
                topic,
                stageIndex,
                students: new Map(),
                createdAt: Date.now()
            };

            activeBroadcastRooms.set(pin, roomData);

            if (typeof callback === 'function') {
                callback({
                    success: true,
                    pin,
                    roomName,
                    topic,
                    stageIndex
                });
            }

            console.log(`[EduSync Broadcast] Created room PIN ${pin} for topic: "${topic}" by ${teacherName}`);
        } catch (err) {
            console.error('[EduSync Broadcast Error] create_broadcast:', err);
            if (typeof callback === 'function') callback({ success: false, error: err.message });
        }
    });

    // 2. STUDENT: Join Classroom Broadcast
    socket.on('edusync_join_broadcast', ({ pin, studentName = 'Student', studentId = 'guest' } = {}, callback) => {
        try {
            const cleanPin = (pin || '').toString().trim();
            const roomData = activeBroadcastRooms.get(cleanPin);

            if (!roomData) {
                if (typeof callback === 'function') {
                    return callback({ success: false, error: 'Broadcast PIN not found or session has ended.' });
                }
                return;
            }

            socket.join(roomData.roomName);
            roomData.students.set(socket.id, {
                socketId: socket.id,
                studentId,
                studentName,
                joinedAt: Date.now()
            });

            // Notify student with current presentation state
            if (typeof callback === 'function') {
                callback({
                    success: true,
                    pin: cleanPin,
                    sessionId: roomData.sessionId,
                    topic: roomData.topic,
                    stageIndex: roomData.stageIndex,
                    teacherName: roomData.teacherName
                });
            }

            // Notify teacher of new attendee
            io.to(roomData.teacherSocketId).emit('edusync_attendee_joined', {
                studentName,
                studentId,
                totalStudents: roomData.students.size
            });

            console.log(`[EduSync Broadcast] ${studentName} joined PIN ${cleanPin} (Total: ${roomData.students.size})`);
        } catch (err) {
            console.error('[EduSync Broadcast Error] join_broadcast:', err);
            if (typeof callback === 'function') callback({ success: false, error: err.message });
        }
    });

    // 3. TEACHER: Stage Advancement / Synchronization
    socket.on('edusync_stage_change', ({ pin, stageIndex = 0 }) => {
        try {
            const cleanPin = (pin || '').toString().trim();
            const roomData = activeBroadcastRooms.get(cleanPin);
            if (!roomData || roomData.teacherSocketId !== socket.id) return;

            roomData.stageIndex = stageIndex;
            // Broadcast to all students in room
            socket.to(roomData.roomName).emit('edusync_stage_synced', {
                stageIndex,
                updatedAt: Date.now()
            });
        } catch (err) {
            console.error('[EduSync Broadcast Error] stage_change:', err);
        }
    });

    // 4. TEACHER: Whiteboard Stroke Real-Time Mirroring
    socket.on('edusync_whiteboard_stroke', ({ pin, stroke, stageId }) => {
        try {
            const cleanPin = (pin || '').toString().trim();
            const roomData = activeBroadcastRooms.get(cleanPin);
            if (!roomData || roomData.teacherSocketId !== socket.id) return;

            socket.to(roomData.roomName).emit('edusync_whiteboard_stroke_synced', {
                stroke,
                stageId
            });
        } catch (_) {}
    });

    // 5. TEACHER: Whiteboard Clear Mirroring
    socket.on('edusync_whiteboard_clear', ({ pin, stageId }) => {
        try {
            const cleanPin = (pin || '').toString().trim();
            const roomData = activeBroadcastRooms.get(cleanPin);
            if (!roomData || roomData.teacherSocketId !== socket.id) return;

            socket.to(roomData.roomName).emit('edusync_whiteboard_clear_synced', {
                stageId
            });
        } catch (_) {}
    });

    // 6. STUDENT: Live Classroom Doubt Alert
    socket.on('edusync_broadcast_doubt', ({ pin, studentName = 'Student', doubt = '', stageIndex = 0 }) => {
        try {
            const cleanPin = (pin || '').toString().trim();
            const roomData = activeBroadcastRooms.get(cleanPin);
            if (!roomData || !doubt.trim()) return;

            io.to(roomData.teacherSocketId).emit('edusync_teacher_doubt_alert', {
                studentName,
                doubt: doubt.trim(),
                stageIndex,
                timestamp: Date.now()
            });
        } catch (_) {}
    });

    // 7. TEACHER: End Broadcast
    socket.on('edusync_end_broadcast', ({ pin }) => {
        try {
            const cleanPin = (pin || '').toString().trim();
            const roomData = activeBroadcastRooms.get(cleanPin);
            if (!roomData || roomData.teacherSocketId !== socket.id) return;

            io.to(roomData.roomName).emit('edusync_broadcast_ended', {
                message: 'Instructor has concluded the live broadcast session.'
            });

            activeBroadcastRooms.delete(cleanPin);
            console.log(`[EduSync Broadcast] Ended room PIN ${cleanPin}`);
        } catch (_) {}
    });

    // 8. DISCONNECT CLEANUP
    socket.on('disconnect', () => {
        try {
            for (const [pin, roomData] of activeBroadcastRooms.entries()) {
                if (roomData.teacherSocketId === socket.id) {
                    // Teacher disconnected: conclude broadcast after 60s grace or immediately notify
                    io.to(roomData.roomName).emit('edusync_broadcast_ended', {
                        message: 'Instructor disconnected from broadcast.'
                    });
                    activeBroadcastRooms.delete(pin);
                    break;
                } else if (roomData.students.has(socket.id)) {
                    roomData.students.delete(socket.id);
                    io.to(roomData.teacherSocketId).emit('edusync_attendee_left', {
                        totalStudents: roomData.students.size
                    });
                    break;
                }
            }
        } catch (_) {}
    });
}

module.exports = {
    registerEduSyncSocketHandlers,
    getActiveBroadcastCount: () => activeBroadcastRooms.size
};

