// Vercel entry point: every /api/* (and /media/*, /.well-known/*) request runs the Express app.
// Static files in public/ are served by Vercel's CDN.
import app from '../server.js';

export default function handler(req, res) {
  return app(req, res);
}
