// File: node-backend/server.js
/**
 * ESP32-CAM Image Receiver Server
 * Receives images from ESP32-CAM and serves them to web clients
 */

const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Configuration
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const IMAGE_DIR = path.join(PUBLIC_DIR, 'images');
const LATEST_IMAGE = path.join(PUBLIC_DIR, 'latest.jpg');

// Ensure directories exist
if (!fs.existsSync(IMAGE_DIR)) {
  fs.mkdirSync(IMAGE_DIR, { recursive: true });
}

// Middleware
app.use(express.raw({
  type: 'image/jpeg',
  limit: '10mb'  // Adjust based on your image size
}));
app.use(express.static(PUBLIC_DIR));

// Store connected clients
let connectedClients = 0;

// Socket.IO connection handling
io.on('connection', (socket) => {
  connectedClients++;
  console.log(`Client connected. Total clients: ${connectedClients}`);
  
  // Send current latest image to new client
  if (fs.existsSync(LATEST_IMAGE)) {
    const imageBuffer = fs.readFileSync(LATEST_IMAGE);
    const base64Image = imageBuffer.toString('base64');
    socket.emit('image', base64Image);
  }
  
  socket.on('disconnect', () => {
    connectedClients--;
    console.log(`Client disconnected. Total clients: ${connectedClients}`);
  });
});

// Upload endpoint for ESP32-CAM
app.post('/upload-image', (req, res) => {
  if (!req.body || req.body.length === 0) {
    return res.status(400).json({ error: 'No image data received' });
  }
  
  const timestamp = Date.now();
  const imageBuffer = req.body;
  
  console.log(`Received image: ${imageBuffer.length} bytes`);
  
  try {
    // Save as latest.jpg
    fs.writeFileSync(LATEST_IMAGE, imageBuffer);
    
    // Save to gallery with timestamp
    const galleryFilename = `image_${timestamp}.jpg`;
    const galleryPath = path.join(IMAGE_DIR, galleryFilename);
    fs.writeFileSync(galleryPath, imageBuffer);
    
    // Convert to base64 for real-time update
    const base64Image = imageBuffer.toString('base64');
    
    // Broadcast to all connected clients
    io.emit('image', base64Image);
    
    // Cleanup old images (keep last 100)
    cleanupOldImages();
    
    res.json({
      success: true,
      message: 'Image received and saved',
      filename: galleryFilename,
      size: imageBuffer.length,
      clients: connectedClients
    });
    
  } catch (error) {
    console.error('Error saving image:', error);
    res.status(500).json({ error: 'Failed to save image' });
  }
});

// Gallery endpoint
app.get('/api/gallery', (req, res) => {
  try {
    const files = fs.readdirSync(IMAGE_DIR)
      .filter(file => file.endsWith('.jpg'))
      .map(file => ({
        filename: file,
        path: `/images/${file}`,
        created: fs.statSync(path.join(IMAGE_DIR, file)).mtime
      }))
      .sort((a, b) => b.created - a.created); // Newest first
    
    res.json({
      count: files.length,
      images: files
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to read gallery' });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    clients: connectedClients,
    latestImage: fs.existsSync(LATEST_IMAGE) ? 'available' : 'not_available'
  });
});

// Helper function to cleanup old images
function cleanupOldImages() {
  try {
    const files = fs.readdirSync(IMAGE_DIR)
      .filter(file => file.endsWith('.jpg'))
      .map(file => ({
        name: file,
        time: fs.statSync(path.join(IMAGE_DIR, file)).mtime.getTime()
      }))
      .sort((a, b) => b.time - a.time); // Newest first
    
    // Keep only the 100 most recent images
    if (files.length > 100) {
      files.slice(100).forEach(file => {
        fs.unlinkSync(path.join(IMAGE_DIR, file.name));
        console.log(`Deleted old image: ${file.name}`);
      });
    }
  } catch (error) {
    console.error('Error cleaning up images:', error);
  }
}

// Start server
server.listen(PORT, '0.0.0.0', () => {
  console.log(`
  ============================================
  ESP32-CAM Image Server Running
  ============================================
  Local:    http://localhost:${PORT}
  Network:  http://${getLocalIP()}:${PORT}
  
  Endpoints:
  - POST /upload-image     : ESP32-CAM upload
  - GET  /api/gallery      : List all images
  - GET  /api/health       : Server health
  - GET  /latest.jpg       : Latest image
  - GET  /                 : Web interface
  
  ============================================
  `);
});

// Get local IP address
function getLocalIP() {
  const interfaces = require('os').networkInterfaces();
  for (const iface of Object.values(interfaces)) {
    for (const config of iface) {
      if (config.family === 'IPv4' && !config.internal) {
        return config.address;
      }
    }
  }
  return 'localhost';
}