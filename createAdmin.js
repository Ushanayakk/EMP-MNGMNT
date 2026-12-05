const bcrypt = require("bcryptjs");

const password = "Admin@123";

const hash = bcrypt.hashSync(password, 10);
console.log("Hashed password:", hash);
