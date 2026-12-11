const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const jwt = require('jsonwebtoken');
const { io: createClient } = require('socket.io-client');
const { createNoteSocketServer } = require('../src/realtime');

const accessSecret = 'test-access-secret';
const noteId = '65f000000000000000000001';

function createNoteStore() {
  const notes = [{
    _id: noteId,
    userId: 'owner-1',
    title: 'Original',
    content: '<p>Draft</p>',
    tags: [],
    color: 'cream',
    isPinned: false,
    isArchived: false,
    isDeleted: false,
    __v: 0,
  }];

  return {
    notes,
    async findOne(filter) {
      return notes.find(note =>
        note._id === filter._id
        && note.userId === filter.userId
        && (!Object.hasOwn(filter, 'isDeleted') || note.isDeleted === filter.isDeleted)
      ) || null;
    },
    async findOneAndUpdate(filter, update) {
      const note = notes.find(item =>
        item._id === filter._id
        && item.userId === filter.userId
        && item.__v === filter.__v
        && item.isDeleted === false
      );
      if (!note) return null;
      Object.assign(note, update.$set);
      note.__v += update.$inc.__v;
      return note;
    },
  };
}

async function setup() {
  const noteStore = createNoteStore();
  const httpServer = createServer();
  const io = createNoteSocketServer(httpServer, { NoteModel: noteStore, accessSecret });
  await new Promise(resolve => httpServer.listen(0, resolve));
  const url = `http://127.0.0.1:${httpServer.address().port}`;
  return {
    io,
    noteStore,
    async close() {
      await new Promise(resolve => io.close(resolve));
    },
    async connect(userId) {
      const client = createClient(url, {
        auth: { token: jwt.sign({ sub: userId }, accessSecret) },
        forceNew: true,
        reconnection: false,
      });
      await new Promise((resolve, reject) => {
        client.once('connect', resolve);
        client.once('connect_error', reject);
      });
      return client;
    },
  };
}

function emitAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    socket.timeout(2000).emit(event, payload, (error, response) => {
      if (error) reject(error);
      else resolve(response);
    });
  });
}

test('only the note owner can join a note room', async (t) => {
  const realtime = await setup();
  t.after(() => realtime.close());
  const otherUser = await realtime.connect('owner-2');
  t.after(() => otherUser.disconnect());

  const result = await emitAck(otherUser, 'note:join', { noteId });

  assert.equal(result.success, false);
  assert.equal(result.message, 'Note not found');
});

test('a session cannot update a note before it joins the owner room', async (t) => {
  const realtime = await setup();
  t.after(() => realtime.close());
  const otherUser = await realtime.connect('owner-2');
  t.after(() => otherUser.disconnect());

  const result = await emitAck(otherUser, 'note:update', {
    noteId,
    expectedVersion: 0,
    title: 'Unauthorized',
  });

  assert.equal(result.success, false);
  assert.equal(result.message, 'Join this note before editing');
  assert.equal(realtime.noteStore.notes[0].title, 'Original');
});

test('owner sessions receive persisted, sanitized note updates', async (t) => {
  const realtime = await setup();
  t.after(() => realtime.close());
  const firstSession = await realtime.connect('owner-1');
  const secondSession = await realtime.connect('owner-1');
  t.after(() => firstSession.disconnect());
  t.after(() => secondSession.disconnect());
  const joined = await emitAck(firstSession, 'note:join', { noteId });
  await emitAck(secondSession, 'note:join', { noteId });

  const updateReceived = new Promise(resolve => secondSession.once('note:updated', resolve));
  const result = await emitAck(firstSession, 'note:update', {
    noteId,
    expectedVersion: joined.data.note.__v,
    title: 'Updated',
    content: '<p>Safe</p><script>alert(1)</script>',
    tags: ['work'],
    color: 'blue',
    isPinned: true,
  });
  const broadcast = await updateReceived;

  assert.equal(result.success, true);
  assert.equal(result.data.note.content.includes('<script>'), false);
  assert.equal(realtime.noteStore.notes[0].title, 'Updated');
  assert.equal(broadcast.data.note.title, 'Updated');
});

test('stale updates are rejected with the current version', async (t) => {
  const realtime = await setup();
  t.after(() => realtime.close());
  const owner = await realtime.connect('owner-1');
  t.after(() => owner.disconnect());
  await emitAck(owner, 'note:join', { noteId });
  await emitAck(owner, 'note:update', { noteId, expectedVersion: 0, title: 'First edit' });

  const stale = await emitAck(owner, 'note:update', { noteId, expectedVersion: 0, title: 'Stale edit' });

  assert.equal(stale.success, false);
  assert.equal(stale.code, 'VERSION_CONFLICT');
  assert.equal(stale.data.note.title, 'First edit');
});

test('unauthenticated sockets are rejected', async (t) => {
  const realtime = await setup();
  t.after(() => realtime.close());
  const client = createClient(`http://127.0.0.1:${realtime.io.httpServer.address().port}`, {
    forceNew: true,
    reconnection: false,
  });
  t.after(() => client.disconnect());

  await assert.rejects(new Promise((resolve, reject) => {
    client.once('connect', resolve);
    client.once('connect_error', reject);
  }), /Authentication required/);
});
