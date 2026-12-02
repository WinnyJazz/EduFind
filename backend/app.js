require("dotenv").config();

var express = require("express");
var path = require("path");
var cookieParser = require("cookie-parser");
var logger = require("morgan");
var cors = require("cors");

// Database
var connectDB = require("./config/db");

// Routes
var usersRouter = require("./routes/users");
var universitiesRouter = require("./routes/universities");
var recommendationsRouter = require("./routes/recommendations");

var app = express();

// Connect MongoDB
connectDB();

// CORS: izinkan localhost + domain frontend dari env FRONTEND_URL
var allowedOrigins = ["http://localhost:3000"];
if (process.env.FRONTEND_URL) {
  allowedOrigins = allowedOrigins.concat(
    process.env.FRONTEND_URL.split(",").map(function (o) {
      return o.trim().replace(/\/$/, "");
    })
  );
}

app.use(
  cors({
    origin: function (origin, callback) {
      // request tanpa origin (Postman, curl, server-to-server) diizinkan
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS: " + origin));
    },
    credentials: true,
  })
);

// Middleware
app.use(logger("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

// Health check
app.get("/", function (req, res) {
  res.json({ status: "ok", message: "EduFind API is running" });
});

app.get("/api", function (req, res) {
  res.json({ status: "ok", message: "EduFind API is running" });
});

// Routes
app.use("/users", usersRouter);
app.use("/api/universities", universitiesRouter);
app.use("/api/recommendations", recommendationsRouter);

// 404 handler
app.use(function (req, res) {
  res.status(404).json({ message: "Route not found: " + req.originalUrl });
});

// Error handler (JSON, tanpa view engine)
app.use(function (err, req, res, next) {
  console.error(err);
  res.status(err.status || 500).json({
    message: err.message || "Internal Server Error",
  });
});

module.exports = app;