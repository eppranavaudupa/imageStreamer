// File: node-backend/public/app.js
/**
 * ESP32-CAM Frontend Application
 * Real-time image display with WebSocket updates
 */

class ESP32CamViewer {
    constructor() {
        this.socket = null;
        this.imageElement = document.getElementById('live-image');
        this.placeholder = document.getElementById('image-placeholder');
        this.connectionStatus = document.getElementById('connection-status');
        this.lastUpdateElement = document.getElementById('last-update');
        this.frameCountElement = document.getElementById('frame-count');
        this.imageSizeElement = document.getElementById('image-size');
        this.imageResolutionElement = document.getElementById('image-resolution');
        this.fpsCounterElement = document.getElementById('fps-counter');
        this.viewModeSelect = document.getElementById('view-mode');
        this.serverTimeElement = document.getElementById('server-time');
        
        this.frameCount = 0;
        this.lastFrameTime = 0;
        this.fps = 0;
        this.frameTimes = [];
        this.pollingInterval = null;
        this.isPolling = false;
        
        this.init();
    }
    
    init() {
        this.setupEventListeners();
        this.updateServerTime();
        this.connectWebSocket();
        
        // Update server time every second
        setInterval(() => this.updateServerTime(), 1000);
        
        // Start polling if WebSocket fails
        setTimeout(() => {
            if (!this.socket || !this.socket.connected) {
                this.fallbackToPolling();
            }
        }, 5000);
    }
    
    setupEventListeners() {
        // View mode change
        this.viewModeSelect.addEventListener('change', (e) => {
            if (e.target.value === 'realtime') {
                this.stopPolling();
                this.connectWebSocket();
            } else {
                this.disconnectWebSocket();
                this.startPolling();
            }
        });
        
        // Refresh button
        document.getElementById('refresh-btn').addEventListener('click', () => {
            this.refreshImage();
        });
        
        // Fullscreen button
        document.getElementById('fullscreen-btn').addEventListener('click', () => {
            this.toggleFullscreen();
        });
        
        // Capture button
        document.getElementById('capture-btn').addEventListener('click', () => {
            this.captureSnapshot();
        });
        
        // Image load event
        this.imageElement.addEventListener('load', () => {
            this.updateImageInfo();
        });
        
        // Handle visibility change
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && this.viewModeSelect.value === 'realtime') {
                this.connectWebSocket();
            }
        });
   