require("dotenv").config()

const express = require("express")
const cors = require("cors")
const http = require("http")
const socketIo = require("socket.io")
const jwt = require("jsonwebtoken")
const path = require("path")

const connectDB = require("./config/db")
const securityController = require("./controllers/securityController")

const authRoutes = require("./routes/auth")
const securityRoutes = require("./routes/security")
const ipInfoRoutes = require("./routes/ipinfo")

const app = express()

// HTTP server create
const server = http.createServer(app)

// Socket.IO setup
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
})

// Middlewares
app.use(cors())
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// Serve static frontend files
app.use(express.static(path.join(__dirname, '../frontend')))

// Share io instance in routes/controllers
app.set("io", io)

// Connect MongoDB
connectDB()

// Root API check
app.get("/", (req, res) => {
  res.json({
    message: "DDS - Digital Defence System API",
    version: "1.0.0",
    status: "active"
  })
})

// Dashboard test route (important for frontend loading)
app.get("/api/dashboard", (req, res) => {
  res.json({
    riskScore: 0,
    totalAttacks: 0,
    loginAttempts: 0,
    alerts: []
  })
})

// Routes
app.use("/api", authRoutes)
app.use("/security", securityRoutes)
app.use("/ipinfo", ipInfoRoutes)

// Socket connection tracking
let connectedClients = 0
const userSocketMap = new Map() // userId -> Set of socketIds
const emailSocketMap = new Map() // email -> Set of socketIds

io.on("connection", (socket) => {

  connectedClients++
  console.log(`🔌 Client connected: ${socket.id} | Total: ${connectedClients}`)

  socket.emit("connected", {
    message: "Connected to DDS Security Server",
    timestamp: new Date()
  })

  // Register user socket session
  socket.on("register_user", (data) => {

    try {

      const { token } = data

      if (!token) return

      const decoded = jwt.verify(token, process.env.JWT_SECRET)

      const userId = decoded.id
      const userEmail = decoded.email

      // Track by userId
      if (!userSocketMap.has(userId)) {
        userSocketMap.set(userId, new Set())
      }
      userSocketMap.get(userId).add(socket.id)

      // Track by email (IMPORTANT for panic mode)
      if (!emailSocketMap.has(userEmail)) {
        emailSocketMap.set(userEmail, new Set())
      }
      emailSocketMap.get(userEmail).add(socket.id)

      socket.userId = userId
      socket.userEmail = userEmail

      socket.join(`user_${userId}`)
      socket.join(`email_${userEmail}`) // Join email-based room

      console.log(`✅ User ${userEmail} (${userId}) registered with socket ${socket.id}`)
      console.log(`📧 Email ${userEmail} has ${emailSocketMap.get(userEmail).size} active sessions`)

      securityController.addUserSession(userId, socket.id)

    } catch (error) {

      console.error("❌ Error registering user:", error.message)

    }

  })

  // Handle disconnect
  socket.on("disconnect", () => {

    connectedClients--

    if (socket.userId) {

      // Remove from userId map
      const sockets = userSocketMap.get(socket.userId)
      if (sockets) {
        sockets.delete(socket.id)
        if (sockets.size === 0) {
          userSocketMap.delete(socket.userId)
        }
      }

      // Remove from email map
      if (socket.userEmail) {
        const emailSockets = emailSocketMap.get(socket.userEmail)
        if (emailSockets) {
          emailSockets.delete(socket.id)
          if (emailSockets.size === 0) {
            emailSocketMap.delete(socket.userEmail)
          }
        }
      }

      securityController.removeUserSession(socket.userId, socket.id)

      console.log(`🔌 User ${socket.userEmail} (${socket.userId}) disconnected: ${socket.id}`)

    }

    console.log(`🔌 Client disconnected: ${socket.id} | Total: ${connectedClients}`)

  })

  socket.on("error", (error) => {
    console.error("⚠ Socket error:", error)
  })

})

// Global error handler
app.use((err, req, res, next) => {

  console.error(err.stack)

  res.status(500).json({
    error: "Something went wrong!"
  })

})

// Start server
const PORT = process.env.PORT || 5000

server.listen(PORT, () => {

  console.log(`🚀 DDS Server running on port ${PORT}`)
  console.log(`📡 Socket.IO ready for real-time communication`)
  console.log(`🛡️ Security monitoring active`)
  console.log(`🔐 Global panic system enabled`)
  console.log(`🌐 Frontend expected at http://127.0.0.1:8080`)

})