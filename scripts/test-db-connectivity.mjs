// Test DATABASE_URL connectivity - validates format without exposing credentials
import pg from 'pg';
import { URL } from 'url';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.log(JSON.stringify({ error: 'DATABASE_URL not set', status: 'missing' }));
  process.exit(1);
}

try {
  // Parse without logging the actual value
  const url = new URL(connectionString);
  const host = url.hostname;
  const port = url.port;
  const db = url.pathname.replace('/', '');
  const user = url.username;
  
  console.log(JSON.stringify({
    status: 'parsing',
    host,
    port: parseInt(port) || 5432,
    database: db,
    userPresent: !!user,
    hasPassword: !!url.password
  }));
  
  // Test connection
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
  
  console.log(JSON.stringify({ status: 'connecting', message: 'Attempting connection...' }));
  
  const client = await pool.connect();
  await client.query('SELECT 1 as test');
  client.release();
  await pool.end();
  
  console.log(JSON.stringify({ 
    status: 'success', 
    message: 'Database connection successful',
    host,
    port: parseInt(port) || 5432,
    database: db
  }));
  
  process.exit(0);
} catch (err) {
  const url = new URL(connectionString);
  const host = url.hostname;
  const port = url.port;
  const db = url.pathname.replace('/', '');
  
  console.log(JSON.stringify({
    status: 'failed',
    error: err.message,
    host,
    port: parseInt(port) || 5432,
    database: db,
    errorCode: err.code || 'unknown'
  }));
  
  process.exit(1);
}