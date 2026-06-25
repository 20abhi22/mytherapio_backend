const mysql = require('mysql');

// create MySQL connection
const conn = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'jobnews3_mytherapyio',
  dateStrings: ['DATETIMES', 'DATE']
});

// connect to MySQL
conn.connect((err) => {
  if (err) throw err;
  console.log('MySQL connected');
});

// export the connection
module.exports = conn;
