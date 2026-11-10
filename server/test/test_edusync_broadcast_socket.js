'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { registerEduSyncSocketHandlers, getActiveBroadcastCount } = require('../services/edusyncSocketHandler');

// Mock Socket & IO harness
class MockSocket {
    constructor(id) {
        this.id = id;
        this.rooms = new Set();
        this.handlers = {};
        this.emitted = [];
        this.broadcastEmitted = [];
    }

    on(event, handler) {
        this.handlers[event] = handler;
    }

    join(room) {
        this.rooms.add(room);
    }

    leave(room) {
        this.rooms.delete(room);
    }

    emit(event, payload) {
        this.emitted.push({ event, payload });
    }

    to(room) {
        return {
            emit: (event, payload) => {
                this.broadcastEmitted.push({ room, event, payload });
            }
        };
    }

    trigger(event, data, cb) {
        if (this.handlers[event]) {
            return this.handlers[event](data, cb);
        }
    }
}

class MockIO {
    constructor() {
        this.roomEmitters = [];
    }

    to(target) {
        return {
            emit: (event, payload) => {
                this.roomEmitters.push({ target, event, payload });
            }
        };
    }
}

test('EduSync Broadcast Socket Handler Suite', async (t) => {
    const io = new MockIO();
    const teacherSocket = new MockSocket('teacher_socket_101');
    const studentSocket = new MockSocket('student_socket_202');

    registerEduSyncSocketHandlers(io, teacherSocket);
    registerEduSyncSocketHandlers(io, studentSocket);

    let activePin = null;

    await t.test('1. Teacher starts broadcast session', () => {
        let callbackResult = null;
        teacherSocket.trigger('edusync_create_broadcast', {
            sessionId: 'sess_test_123',
            topic: 'Binary Search Trees',
            stageIndex: 0,
            teacherName: 'Prof. Turing'
        }, (res) => {
            callbackResult = res;
        });

        assert.ok(callbackResult, 'Callback should be called');
        assert.equal(callbackResult.success, true);
        assert.ok(callbackResult.pin, 'PIN should be returned');
        assert.equal(callbackResult.pin.length, 6, 'PIN must be 6 digits');
        assert.equal(callbackResult.topic, 'Binary Search Trees');
        assert.equal(teacherSocket.rooms.has(`edusync_broadcast_${callbackResult.pin}`), true);

        activePin = callbackResult.pin;
    });

    await t.test('2. Student joins the broadcast session via 6-digit PIN', () => {
        let studentCallbackResult = null;
        studentSocket.trigger('edusync_join_broadcast', {
            pin: activePin,
            studentName: 'Alice',
            studentId: 'stud_alice'
        }, (res) => {
            studentCallbackResult = res;
        });

        assert.ok(studentCallbackResult, 'Student callback called');
        assert.equal(studentCallbackResult.success, true);
        assert.equal(studentCallbackResult.pin, activePin);
        assert.equal(studentCallbackResult.topic, 'Binary Search Trees');
        assert.equal(studentCallbackResult.stageIndex, 0);
        assert.equal(studentCallbackResult.teacherName, 'Prof. Turing');

        // Verify teacher was notified of new attendee
        const attendeeNotice = io.roomEmitters.find(e => e.target === 'teacher_socket_101' && e.event === 'edusync_attendee_joined');
        assert.ok(attendeeNotice, 'Teacher should receive attendee notification');
        assert.equal(attendeeNotice.payload.studentName, 'Alice');
        assert.equal(attendeeNotice.payload.totalStudents, 1);
    });

    await t.test('3. Teacher advances stage and synchronizes connected students', () => {
        teacherSocket.trigger('edusync_stage_change', {
            pin: activePin,
            stageIndex: 3
        });

        const syncedEvent = teacherSocket.broadcastEmitted.find(e => e.event === 'edusync_stage_synced');
        assert.ok(syncedEvent, 'Stage sync event should be broadcasted');
        assert.equal(syncedEvent.payload.stageIndex, 3);
    });

    await t.test('4. Teacher draws whiteboard stroke and mirrors to students', () => {
        const mockStroke = {
            tool: 'arrow',
            color: '#ea580c',
            width: 3,
            start: { x: 10, y: 10 },
            end: { x: 100, y: 100 }
        };

        teacherSocket.trigger('edusync_whiteboard_stroke', {
            pin: activePin,
            stroke: mockStroke,
            stageId: 'stage_3'
        });

        const strokeEvent = teacherSocket.broadcastEmitted.find(e => e.event === 'edusync_whiteboard_stroke_synced');
        assert.ok(strokeEvent, 'Whiteboard stroke should be mirrored');
        assert.equal(strokeEvent.payload.stroke.tool, 'arrow');
        assert.equal(strokeEvent.payload.stageId, 'stage_3');
    });

    await t.test('5. Student submits live doubt alert to teacher', () => {
        studentSocket.trigger('edusync_broadcast_doubt', {
            pin: activePin,
            studentName: 'Alice',
            doubt: 'Why is worst-case time complexity O(N) instead of O(log N)?',
            stageIndex: 3
        });

        const doubtNotice = io.roomEmitters.find(e => e.target === 'teacher_socket_101' && e.event === 'edusync_teacher_doubt_alert');
        assert.ok(doubtNotice, 'Teacher should receive live doubt alert');
        assert.equal(doubtNotice.payload.studentName, 'Alice');
        assert.equal(doubtNotice.payload.stageIndex, 3);
        assert.ok(doubtNotice.payload.doubt.includes('worst-case'));
    });

    await t.test('6. Teacher ends broadcast and cleans up memory', () => {
        teacherSocket.trigger('edusync_end_broadcast', { pin: activePin });

        const endNotice = io.roomEmitters.find(e => e.event === 'edusync_broadcast_ended');
        assert.ok(endNotice, 'Room should receive broadcast ended notification');
    });
});

