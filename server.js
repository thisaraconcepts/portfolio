const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const app = express();
const port = Number(process.env.PORT) || 3000;

// ====================== Middleware =====================
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '1mb' }));

// ====================== Storage configuration =====================
// STORAGE=auto (default): use SQL Server when msnodesqlv8 is installed and
// reachable, otherwise safely fall back to a local JSON file.
// STORAGE=sql: require SQL Server.
// STORAGE=file: always use the local JSON file.
const storageMode = String(process.env.STORAGE || 'auto').toLowerCase();
const dbServer = process.env.DB_SERVER || 'DESKTOP-J6BE3PL\\SQLEXPRESS';
const dbName = process.env.DB_NAME || 'PortfolioDB';
const dataDir = path.join(__dirname, 'data');
const dataFile = path.join(dataDir, 'contact-messages.json');

let sql = null;
let sqlPool = null;
let activeStorage = 'file';

function isSafeDatabaseName(name) {
    return /^[A-Za-z0-9_]+$/.test(name);
}

async function ensureFileStorage() {
    await fsp.mkdir(dataDir, { recursive: true });
    try {
        await fsp.access(dataFile, fs.constants.F_OK);
    } catch (_) {
        await fsp.writeFile(dataFile, '[]\n', 'utf8');
    }
}

async function initSqlStorage() {
    if (!isSafeDatabaseName(dbName)) {
        throw new Error('DB_NAME contains unsupported characters.');
    }

    // Windows Authentication support for SQL Server Express.
    // Install once on Windows if you want SQL storage:
    // npm install msnodesqlv8
    sql = require('mssql/msnodesqlv8');

    const baseConfig = {
        server: dbServer,
        driver: 'msnodesqlv8',
        options: {
            trustedConnection: true,
            trustServerCertificate: true
        },
        pool: {
            max: 10,
            min: 0,
            idleTimeoutMillis: 30000
        }
    };

    // First connect to master so the app can create PortfolioDB if required.
    const masterPool = await new sql.ConnectionPool({
        ...baseConfig,
        database: 'master'
    }).connect();

    await masterPool.request().query(`
        IF DB_ID(N'${dbName}') IS NULL
        BEGIN
            CREATE DATABASE [${dbName}];
        END
    `);
    await masterPool.close();

    sqlPool = await new sql.ConnectionPool({
        ...baseConfig,
        database: dbName
    }).connect();

    await sqlPool.request().query(`
        IF OBJECT_ID(N'dbo.ContactMessages', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.ContactMessages (
                id INT IDENTITY(1,1) PRIMARY KEY,
                name NVARCHAR(100) NOT NULL,
                email NVARCHAR(255) NOT NULL,
                message NVARCHAR(MAX) NOT NULL,
                created_at DATETIME2 NOT NULL CONSTRAINT DF_ContactMessages_created_at DEFAULT SYSUTCDATETIME()
            );
        END
    `);

    activeStorage = 'sql';
    console.log(`Connected to SQL Server: ${dbServer} / ${dbName}`);
}

async function initializeStorage() {
    await ensureFileStorage();

    if (storageMode === 'file') {
        activeStorage = 'file';
        console.log(`Using file storage: ${dataFile}`);
        return;
    }

    try {
        await initSqlStorage();
    } catch (error) {
        if (storageMode === 'sql') {
            console.error('SQL storage was requested but could not start.');
            throw error;
        }

        activeStorage = 'file';
        console.warn('SQL Server is not available, using local file storage instead.');
        console.warn(`Reason: ${error.message}`);
    }
}

async function saveContactMessage({ name, email, message }) {
    if (activeStorage === 'sql' && sqlPool && sql) {
        await sqlPool.request()
            .input('name', sql.NVarChar(100), name)
            .input('email', sql.NVarChar(255), email)
            .input('message', sql.NVarChar(sql.MAX), message)
            .query(`
                INSERT INTO dbo.ContactMessages (name, email, message)
                VALUES (@name, @email, @message)
            `);
        return;
    }

    const raw = await fsp.readFile(dataFile, 'utf8');
    let messages = [];
    try {
        messages = JSON.parse(raw);
        if (!Array.isArray(messages)) messages = [];
    } catch (_) {
        messages = [];
    }

    messages.push({
        id: Date.now(),
        name,
        email,
        message,
        created_at: new Date().toISOString()
    });

    await fsp.writeFile(dataFile, JSON.stringify(messages, null, 2) + '\n', 'utf8');
}

// ====================== API =====================
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'Portfolio API is running',
        storage: activeStorage
    });
});

app.post('/api/contact', async (req, res) => {
    try {
        const name = String(req.body.name || '').trim();
        const email = String(req.body.email || '').trim();
        const message = String(req.body.message || '').trim();

        if (!name || !email || !message) {
            return res.status(400).json({
                success: false,
                message: 'Please provide name, email, and message.'
            });
        }

        if (name.length > 100 || email.length > 255 || message.length > 10000) {
            return res.status(400).json({
                success: false,
                message: 'One or more fields are too long.'
            });
        }

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailPattern.test(email)) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a valid email address.'
            });
        }

        await saveContactMessage({ name, email, message });

        return res.status(201).json({
            success: true,
            message: 'Your message has been sent successfully!'
        });
    } catch (error) {
        console.error('Error saving contact message:', error);
        return res.status(500).json({
            success: false,
            message: 'An error occurred while sending the message.'
        });
    }
});

// ====================== Frontend =====================
// Serve the existing portfolio exactly as designed from the parent directory.
const frontendDir = path.resolve(__dirname, '..');
app.use(express.static(frontendDir));

app.get('/', (req, res) => {
    res.sendFile(path.join(frontendDir, 'index.html'));
});

// ====================== Start server =====================
async function start() {
    try {
        await initializeStorage();
        app.listen(port, () => {
            console.log(`Portfolio is running at http://localhost:${port}`);
            console.log(`API health: http://localhost:${port}/api/health`);
        });
    } catch (error) {
        console.error('Server startup failed:', error);
        process.exit(1);
    }
}

start();
