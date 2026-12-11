const dns = require("node:dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);

require("dotenv").config();

const express = require("express")
const cors = require("cors")
const connectDB = require("./config/db.js")
const userRoutes = require("./routes/userRoutes.js");


const app = express();

app.use(cors({
    origin: "https://client-vzb8-kohl.vercel.app/",
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true
}));
app.use(express.json())
app.use(express.urlencoded({extended : true}))


// Default Route
app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Backend API is running!"
    });
});

// Auth Routes
app.use("/api/auth", require("./routes/authRoutes"));

// users Routes
app.use("/api/users", userRoutes);



// 404 Handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found"
    });
});



const PORT = process.env.PORT || 5000

connectDB();


const startServer = async () => {
    try {
        await connectDB();

        app.listen(PORT, "0.0.0.0", () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
};

startServer();