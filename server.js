const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

app.use(cors());
app.use(express.static("public"));

let latestImage = null;

// ========== ESP32 Upload Image ==========
app.post("/upload-image", (req, res) => {
  let data = Buffer.alloc(0);

  req.on("data", chunk => {
    data = Buffer.concat([data, chunk]);
  });

  req.on("end", () => {
    console.log("Received image:", data.length, "bytes");

    latestImage = `data:image/jpeg;base64,${data.toString("base64")}`;

    // Send to all frontend clients
    io.emit("image", latestImage);

    res.status(200).send("OK");
  });
});

// ========== Serve Latest Image ==========
app.get("/latest", (req, res) => {
  if (!latestImage) return res.status(404).send("No image yet");
  res.send(latestImage);
});

io.on("connection", (socket) => {
  console.log("Frontend connected:", socket.id);

  if (latestImage) {
    socket.emit("image", latestImage);
  }
});

// Start Server
server.listen(3000, () => {
  console.log("Server running on http://0.0.0.0:3000");
});
