const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { createServer } = require('http');
const mongoose = require('mongoose');
const app = require('./app');
const { createNoteSocketServer } = require('./realtime');
const getJwtSecrets = require('./config/jwt');

const port = process.env.PORT || 5000;

async function start() {
  getJwtSecrets();
  if (process.env.MONGO_URI) {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');
  } else {
    console.log('MONGO_URI is not set; API health and demo routes are available');
  }
  const httpServer = createServer(app);
  createNoteSocketServer(httpServer);
  httpServer.listen(port, () => console.log(`NoteFlow API listening on port ${port}`));
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
