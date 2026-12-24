// ==========================================
// EVENTEASE BACKEND SERVER
// ==========================================

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const jwt = require("jsonwebtoken");
const db = require("./db");
const crypto = require("crypto");
const { sendOTPEmail } = require("./email");

const app = express();
app.set("trust proxy", 1);
// Login rate limiter
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Maximum 5 attempts
  message: {
    message: "Too many login attempts. Please try again after 15 minutes."
  },
  standardHeaders: true,
  legacyHeaders: false
});
// OTP verification rate limiter
const otpVerificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: {
    message: "Too many incorrect OTP attempts. Please try again after 15 minutes."
  },
  standardHeaders: true,
  legacyHeaders: false
});
app.use(cors());
app.use(express.json());

// ==========================================
// HOME ROUTE
// ==========================================

app.get("/", (req, res) => {
  res.send("EventEase Backend is Running!");
});

// ==========================================
// ADMIN LOGIN
// ==========================================

app.post("/api/auth/login", loginLimiter, (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({
      message: "Username and password are required"
    });
  }

  db.query(
    "SELECT * FROM admins WHERE username = ?",
    [username],
    async (err, results) => {
      if (err) {
  console.error("Admin login database error:", err);

  return res.status(500).json({
    message: "Unable to login. Please try again later."
  });
}

      if (results.length === 0) {
        return res.status(401).json({
          message: "Invalid username or password"
        });
      }

      try {
        const admin = results[0];

        const passwordMatch = await bcrypt.compare(
          password,
          admin.password
        );

        if (!passwordMatch) {
          return res.status(401).json({
            message: "Invalid username or password"
          });
        }

        if (!process.env.JWT_SECRET) {
          return res.status(500).json({
            message: "Authentication configuration error."
          });
        }

        const token = jwt.sign(
        {
           admin_id: admin.admin_id,
           username: admin.username,
           role: "admin"
        },
          process.env.JWT_SECRET,
          { expiresIn: "1d" }
        );

        res.json({
          message: "Login successful!",
          token: token,
          admin: {
            admin_id: admin.admin_id,
            username: admin.username,
            email: admin.email
          }
        });

      } catch (error) {
  console.error("Admin login error:", error);

  res.status(500).json({
    message: "Unable to login. Please try again later."
  });
}
    }
  );
});
// ==========================================
// STUDENT ACCOUNT ACTIVATION AND LOGIN
// ==========================================

// 1. REQUEST OTP

app.post("/api/student/auth/request-otp", loginLimiter, (req, res) => {
  const { student_id, email } = req.body;

  if (!student_id || !email) {
    return res.status(400).json({
      message: "Student ID and email are required."
    });
  }

  db.query(
    `SELECT student_id, email, email_verified
     FROM students
     WHERE student_id = ? AND LOWER(email) = LOWER(?)`,
    [student_id, email.trim()],
    (err, students) => {

      if (err) {
        console.error(err);
        return res.status(500).json({
          message: "Unable to process request."
        });
      }

      if (students.length === 0) {
        return res.status(400).json({
          message: "Student ID and email do not match."
        });
      }

      const student = students[0];

      if (student.email_verified) {
        return res.status(409).json({
          message: "Account already activated. Please login."
        });
      }

      // 60-second resend cooldown
      db.query(
        `SELECT otp_id FROM student_otp
         WHERE student_id = ?
         AND created_at >= DATE_SUB(NOW(), INTERVAL 60 SECOND)
         LIMIT 1`,
        [student.student_id],
        (cooldownErr, recentOtps) => {

          if (cooldownErr) {
            return res.status(500).json({
              message: "Unable to check OTP request."
            });
          }

          if (recentOtps.length > 0) {
            return res.status(429).json({
              message: "Please wait 60 seconds before requesting another OTP."
            });
          }

          // Generate six-digit OTP
          const otp = crypto.randomInt(100000, 1000000).toString();

          bcrypt.hash(otp, 10, (hashErr, otpHash) => {

            if (hashErr) {
              return res.status(500).json({
                message: "OTP generation failed."
              });
            }

            // Delete previous OTP
            db.query(
              "DELETE FROM student_otp WHERE student_id = ?",
              [student.student_id],
              (deleteErr) => {

                if (deleteErr) {
                  return res.status(500).json({
                    message: "Unable to prepare OTP."
                  });
                }

                // Save OTP with 5-minute expiry
                db.query(
                  `INSERT INTO student_otp
                   (student_id, otp_hash, expires_at)
                   VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE))`,
                  [student.student_id, otpHash],
                  async (insertErr) => {

                    if (insertErr) {
                      return res.status(500).json({
                        message: "Unable to save OTP."
                      });
                    }

                    try {
                      await sendOTPEmail(student.email, otp);

                      res.json({
                        message: "OTP sent successfully. Check your email. It expires in 5 minutes."
                      });

                    } catch (emailErr) {

                      console.error("Email error:", emailErr);

                      db.query(
                        "DELETE FROM student_otp WHERE student_id = ?",
                        [student.student_id],
                        () => {}
                      );

                      res.status(500).json({
                        message: "Unable to send OTP email. Please try again later."
                      });
                    }
                  }
                );
              }
            );
          });
        }
      );
    }
  );
});


// ==========================================
// 2. VERIFY OTP AND ACTIVATE ACCOUNT
// ==========================================

app.post("/api/student/auth/activate", otpVerificationLimiter, (req, res) => {

  const {
    student_id,
    email,
    otp,
    password
  } = req.body;

  if (!student_id || !email || !otp || !password) {
    return res.status(400).json({
      message: "All fields are required."
    });
  }

  if (!/^\d{6}$/.test(String(otp))) {
    return res.status(400).json({
      message: "Enter a valid 6-digit OTP."
    });
  }

  if (String(password).length < 8) {
    return res.status(400).json({
      message: "Password must contain at least 8 characters."
    });
  }

  db.query(
    `SELECT student_id, email, email_verified
     FROM students
     WHERE student_id = ? AND LOWER(email) = LOWER(?)`,
    [student_id, email.trim()],
    (err, students) => {

      if (err) {
        return res.status(500).json({
          message: "Unable to verify student."
        });
      }

      if (students.length === 0) {
        return res.status(400).json({
          message: "Student details do not match."
        });
      }

      const student = students[0];

      if (student.email_verified) {
        return res.status(409).json({
          message: "Account already activated."
        });
      }

      // Get latest unexpired OTP
      db.query(
        `SELECT otp_id, otp_hash
         FROM student_otp
         WHERE student_id = ?
         AND expires_at > NOW()
         ORDER BY created_at DESC
         LIMIT 1`,
        [student.student_id],
        (otpErr, otpRows) => {

          if (otpErr) {
            return res.status(500).json({
              message: "OTP verification failed."
            });
          }

          if (otpRows.length === 0) {
            return res.status(400).json({
              message: "OTP expired or not found. Request a new OTP."
            });
          }

          bcrypt.compare(
            String(otp),
            otpRows[0].otp_hash,
            (compareErr, matched) => {

              if (compareErr) {
                return res.status(500).json({
                  message: "OTP verification failed."
                });
              }

              if (!matched) {
                return res.status(400).json({
                  message: "Incorrect OTP."
                });
              }

              // Hash student password
              bcrypt.hash(String(password), 10, (passwordErr, passwordHash) => {

                if (passwordErr) {
                  return res.status(500).json({
                    message: "Password creation failed."
                  });
                }

                // Activate account
                db.query(
                  `UPDATE students
                   SET password = ?, email_verified = TRUE
                   WHERE student_id = ? AND LOWER(email) = LOWER(?)`,
                  [passwordHash, student.student_id, email.trim()],
                  (updateErr, result) => {

                    if (updateErr) {
                      return res.status(500).json({
                        message: "Account activation failed."
                      });
                    }

                    if (result.affectedRows === 0) {
                      return res.status(400).json({
                        message: "Unable to activate account."
                      });
                    }

                    // OTP can only be used once
                    db.query(
                      "DELETE FROM student_otp WHERE student_id = ?",
                      [student.student_id],
                      () => {}
                    );

                    res.json({
                      message: "Account activated successfully. You can now login."
                    });

                  }
                );
              });
            }
          );
        }
      );
    }
  );
});


// ==========================================
// 3. STUDENT LOGIN
// ==========================================

app.post("/api/student/auth/login", loginLimiter, (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      message: "Email and password are required."
    });
  }

  db.query(
    `SELECT student_id, name, email, department,
            nss_member, password, email_verified
     FROM students
     WHERE LOWER(email) = LOWER(?)`,
    [email.trim()],
    (err, students) => {

      if (err) {
        return res.status(500).json({
          message: "Login failed."
        });
      }

      if (
        students.length === 0 ||
        !students[0].email_verified ||
        !students[0].password
      ) {
        return res.status(401).json({
          message: "Invalid login details or account not activated."
        });
      }

      const student = students[0];

      bcrypt.compare(
        String(password),
        student.password,
        (compareErr, matched) => {

          if (compareErr) {
            return res.status(500).json({
              message: "Login failed."
            });
          }

          if (!matched) {
            return res.status(401).json({
              message: "Invalid email or password."
            });
          }

          if (!process.env.JWT_SECRET) {
  return res.status(500).json({
    message: "Authentication configuration error."
  });
}
          const token = jwt.sign(
            {
              student_id: student.student_id,
              email: student.email,
              role: "student"
            },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
          );

          res.json({
            message: "Student login successful!",
            token: token,
            student: {
              student_id: student.student_id,
              name: student.name,
              email: student.email,
              department: student.department,
              nss_member: student.nss_member
            }
          });

        }
      );
    }
  );
});


// ==========================================
// STUDENT TOKEN VERIFICATION
// ==========================================

function verifyStudentToken(req, res, next) {

  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Please login as a student."
    });
  }

  try {

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    if (decoded.role !== "student" || !decoded.student_id) {
      return res.status(403).json({
        message: "Student access only."
      });
    }

    req.student = decoded;

    next();

  } catch (error) {

    return res.status(401).json({
      message: "Invalid or expired student token."
    });

  }
}
// ==========================================
// STUDENT UPCOMING EVENTS
// ==========================================

app.get("/api/student/events", verifyStudentToken, (req, res) => {

  const sql = `
    SELECT
      event_id,
      event_name,
      description,
      event_date,
      venue
    FROM events
    WHERE event_date >= CURDATE()
    ORDER BY event_date ASC
  `;

  db.query(sql, (err, results) => {

    if (err) {
      console.error("Student events error:", err);

      return res.status(500).json({
        message: "Unable to fetch upcoming events."
      });
    }

    res.json(results);

  });

});
// ==========================================
// STUDENT MY REGISTRATIONS
// ==========================================

app.get("/api/student/registrations", verifyStudentToken, (req, res) => {

  const sql = `
    SELECT
      er.registration_id,
      er.event_id,
      e.event_name,
      e.description,
      e.event_date,
      e.venue,
      er.registration_date,
      er.status
    FROM event_registrations er
    INNER JOIN events e
      ON er.event_id = e.event_id
    WHERE er.student_id = ?
    ORDER BY er.registration_date DESC
  `;

  db.query(sql, [req.student.student_id], (err, results) => {

    if (err) {
      console.error("Student registrations error:", err);

      return res.status(500).json({
        message: "Unable to fetch your registrations."
      });
    }

    res.json(results);

  });

});
// ==========================================
// STUDENT ANNOUNCEMENTS
// ==========================================

app.get("/api/student/announcements", verifyStudentToken, (req, res) => {

  const sql = `
    SELECT
      announcement_id,
      title,
      message,
      created_at
    FROM announcements
    ORDER BY created_at DESC
  `;

  db.query(sql, (err, results) => {

    if (err) {
      console.error("Student announcements error:", err);

      return res.status(500).json({
        message: "Unable to fetch announcements."
      });
    }

    res.json(results);

  });

});
// ==========================================
// STUDENT MY ATTENDANCE
// ==========================================

app.get("/api/student/attendance", verifyStudentToken, (req, res) => {

  const sql = `
    SELECT
      a.attendance_id,
      e.event_name,
      e.event_date,
      a.attendance_date,
      a.status
    FROM attendance a
    INNER JOIN events e
      ON a.event_id = e.event_id
    WHERE a.student_id = ?
    ORDER BY a.attendance_date DESC
  `;

  db.query(sql, [req.student.student_id], (err, results) => {

    if (err) {
      console.error("Student attendance error:", err);

      return res.status(500).json({
        message: "Unable to fetch your attendance."
      });
    }

    res.json(results);

  });

});
// ==========================================
// STUDENT MY CERTIFICATES
// ==========================================

app.get("/api/student/certificates", verifyStudentToken, (req, res) => {

  const sql = `
    SELECT
      c.certificate_id,
      c.certificate_name,
      c.certificate_url,
      c.verification_code,
      c.issued_date,
      e.event_name
    FROM certificates c
    LEFT JOIN events e
      ON c.event_id = e.event_id
    WHERE c.student_id = ?
    ORDER BY c.issued_date DESC
  `;

  db.query(sql, [req.student.student_id], (err, results) => {

    if (err) {
      console.error("Student certificates error:", err);

      return res.status(500).json({
        message: "Unable to fetch your certificates."
      });
    }

    res.json(results);

  });

});
// ==========================================
// JWT AUTHENTICATION MIDDLEWARE
// ==========================================

function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Access denied. Please login first."
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    if (decoded.role !== "admin" || !decoded.admin_id) {
  return res.status(403).json({
    message: "Admin access only."
  });
}

req.admin = decoded;

next();

  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token. Please login again."
    });
  }
}

// Protect all API routes below this point.
// Login remains publicly accessible.

app.use("/api", verifyToken);

// ==========================================
// STUDENT MANAGEMENT
// ==========================================

// Get all students
app.get("/api/students", (req, res) => {
  db.query(
    "SELECT student_id, name, email, department, nss_member, email_verified FROM students ORDER BY student_id ASC",
    (err, results) => {
      if (err) {
  console.error("Fetch students error:", err);

  return res.status(500).json({
    message: "Unable to fetch students."
  });
}

      res.json(results);
    }
  );
});
// ADD NEW STUDENT (ADMIN ONLY)
app.post("/api/students", (req, res) => {
  const { name, email, department, nss_member } = req.body;

  if (!name?.trim() || !email?.trim() || !department?.trim()) {
    return res.status(400).json({
      message: "Name, email and department are required."
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const membership = Number(nss_member);

  if (![0, 1].includes(membership)) {
    return res.status(400).json({
      message: "Invalid NSS membership status."
    });
  }

  const sql = `
    INSERT INTO students
    (name, email, department, nss_member, email_verified)
VALUES (?, ?, ?, ?, 0)
  `;

  db.query(
    sql,
    [name.trim(), normalizedEmail, department.trim(), membership],
    (err, result) => {
      if (err) {
        if (err.code === "ER_DUP_ENTRY") {
          return res.status(409).json({
            message: "This email is already registered."
          });
        }

        console.error("Add student error:", err);

        return res.status(500).json({
          message: "Unable to add student."
        });
      }

      return res.status(201).json({
        message: "Student added successfully!",
        student_id: result.insertId
      });
    }
  );
});

 
// ==========================================
// ADMIN CERTIFICATE MANAGEMENT
// ==========================================

// Get all issued certificates
app.get("/api/certificates", (req, res) => {
  const sql = `
    SELECT
      c.certificate_id,
      c.student_id,
      s.name AS student_name,
      c.event_id,
      e.event_name,
      c.certificate_name,
      c.certificate_url,
      c.verification_code,
      c.issued_date
    FROM certificates c
    INNER JOIN students s ON c.student_id = s.student_id
    LEFT JOIN events e ON c.event_id = e.event_id
    ORDER BY c.issued_date DESC
  `;

  db.query(sql, (err, results) => {
    if (err) {
      console.error("Admin certificates error:", err);
      return res.status(500).json({
        message: "Unable to fetch certificates."
      });
    }

    res.json(results);
  });
});

// Issue a certificate
app.post("/api/certificates", (req, res) => {
  const { student_id, event_id, certificate_name } = req.body;

  if (!student_id || !event_id || !certificate_name?.trim()) {
    return res.status(400).json({
      message: "Student, event and certificate name are required."
    });
  }

  const verificationCode = crypto.randomBytes(16).toString("hex");

  const sql = `
    INSERT INTO certificates
    (student_id, event_id, certificate_name, certificate_url,
     verification_code, issued_date, issued_by)
    VALUES (?, ?, ?, ?, ?, CURDATE(), ?)
  `;

  db.query(
    sql,
    [
      student_id,
      event_id,
      certificate_name.trim(),
      "",
      verificationCode,
      req.admin.admin_id
    ],
    (err, result) => {
      if (err) {
        console.error("Issue certificate error:", err);
        return res.status(500).json({
          message: "Unable to issue certificate."
        });
      }

      res.status(201).json({
        message: "Certificate issued successfully!",
        certificate_id: result.insertId,
        verification_code: verificationCode
      });
    }
  );
});

// ==========================================
// EVENT MANAGEMENT
// ==========================================

// Get all events

app.get("/api/events", (req, res) => {
  const sql = `
    SELECT *
    FROM events
    ORDER BY event_date DESC
  `;

  db.query(sql, (err, results) => {
    if (err) {
  console.error("Fetch events error:", err);

  return res.status(500).json({
    message: "Unable to fetch events."
  });
}

    res.json(results);
  });
});

// Add event

app.post("/api/events", (req, res) => {
  const {
    event_name,
    description,
    event_date,
    venue
  } = req.body;

  if (!event_name || !event_date || !venue) {
    return res.status(400).json({
      message: "Event name, date and venue are required"
    });
  }

  const sql = `
    INSERT INTO events
    (event_name, description, event_date, venue)
    VALUES (?, ?, ?, ?)
  `;

  db.query(
    sql,
    [
      event_name,
      description || "",
      event_date,
      venue
    ],
    (err, result) => {
      if (err) {
  console.error("Add event error:", err);

  return res.status(500).json({
    message: "Unable to add event."
  });
}

      res.status(201).json({
        message: "Event added successfully!",
        event_id: result.insertId
      });
    }
  );
});

// Update event

app.put("/api/events/:id", (req, res) => {
  const {
    event_name,
    description,
    event_date,
    venue
  } = req.body;

  if (!event_name || !event_date || !venue) {
    return res.status(400).json({
      message: "Event name, date and venue are required"
    });
  }

  const sql = `
    UPDATE events
    SET event_name = ?,
        description = ?,
        event_date = ?,
        venue = ?
    WHERE event_id = ?
  `;

  db.query(
    sql,
    [
      event_name,
      description || "",
      event_date,
      venue,
      req.params.id
    ],
    (err, result) => {
      if (err) {
  console.error("Update event error:", err);

  return res.status(500).json({
    message: "Unable to update event."
  });
}

      if (result.affectedRows === 0) {
        return res.status(404).json({
          message: "Event not found"
        });
      }

      res.json({
        message: "Event updated successfully!"
      });
    }
  );
});

// Delete event

app.delete("/api/events/:id", (req, res) => {
  db.query(
    "DELETE FROM events WHERE event_id = ?",
    [req.params.id],
    (err, result) => {
      if (err) {
  console.error("Delete event error:", err);

  return res.status(500).json({
    message: "Unable to delete event."
  });
}
      if (result.affectedRows === 0) {
        return res.status(404).json({
          message: "Event not found"
        });
      }

      res.json({
        message: "Event deleted successfully!"
      });
    }
  );
});

// ==========================================
// ATTENDANCE MANAGEMENT
// ==========================================

// Get attendance for an event

app.get("/api/attendance/:eventId", (req, res) => {
  const sql = `
    SELECT
      s.student_id,
      s.name,
      s.department,
      COALESCE(a.status, 'Not Marked')
        AS attendance_status
    FROM students s
    LEFT JOIN attendance a
      ON s.student_id = a.student_id
      AND a.event_id = ?
    ORDER BY s.name
  `;

  db.query(
    sql,
    [req.params.eventId],
    (err, results) => {
      if (err) {
  console.error("Fetch attendance error:", err);

  return res.status(500).json({
    message: "Unable to fetch attendance."
  });
}

      res.json(results);
    }
  );
});

// Save attendance

app.post("/api/attendance", (req, res) => {
  const {
    student_id,
    event_id,
    status
  } = req.body;

  if (
    !student_id ||
    !event_id ||
    !["Present", "Absent"].includes(status)
  ) {
    return res.status(400).json({
      message: "Valid student, event and status are required"
    });
  }

  const sql = `
    INSERT INTO attendance
    (student_id, event_id, attendance_date, status)
    VALUES (?, ?, CURDATE(), ?)
    ON DUPLICATE KEY UPDATE
      status = VALUES(status),
      attendance_date = CURDATE(),
      marked_at = CURRENT_TIMESTAMP
  `;

  db.query(
    sql,
    [student_id, event_id, status],
    (err) => {
      if (err) {
  console.error("Save attendance error:", err);

  return res.status(500).json({
    message: "Unable to save attendance."
  });
}

      res.json({
        message: "Attendance saved successfully!"
      });
    }
  );
});

// ==========================================
// ANNOUNCEMENTS MANAGEMENT
// ==========================================

// Get all announcements

app.get("/api/announcements", (req, res) => {
  const sql = `
    SELECT *
    FROM announcements
    ORDER BY created_at DESC
  `;

  db.query(sql, (err, results) => {
    if (err) {
  console.error("Fetch announcements error:", err);

  return res.status(500).json({
    message: "Unable to fetch announcements."
  });
}

    res.json(results);
  });
});

// Add announcement

app.post("/api/announcements", (req, res) => {
  const { title, message } = req.body;

  if (!title || !message) {
    return res.status(400).json({
      message: "Title and message are required"
    });
  }

  const sql = `
    INSERT INTO announcements
    (title, message, created_by)
    VALUES (?, ?, ?)
  `;

  db.query(
    sql,
    [title, message, req.admin.admin_id],
    (err, result) => {
      if (err) {
  console.error("Add announcement error:", err);

  return res.status(500).json({
    message: "Unable to publish announcement."
  });
}

      res.status(201).json({
        message: "Announcement published successfully!",
        announcement_id: result.insertId
      });
    }
  );
});

// Update announcement

app.put("/api/announcements/:id", (req, res) => {
  const { title, message } = req.body;

  if (!title || !message) {
    return res.status(400).json({
      message: "Title and message are required"
    });
  }

  const sql = `
    UPDATE announcements
    SET title = ?, message = ?
    WHERE announcement_id = ?
  `;

  db.query(
    sql,
    [title, message, req.params.id],
    (err, result) => {
      if (err) {
  console.error("Update announcement error:", err);

  return res.status(500).json({
    message: "Unable to update announcement."
  });
}

      if (result.affectedRows === 0) {
        return res.status(404).json({
          message: "Announcement not found"
        });
      }

      res.json({
        message: "Announcement updated successfully!"
      });
    }
  );
});

// Delete announcement

app.delete("/api/announcements/:id", (req, res) => {
  const sql = `
    DELETE FROM announcements
    WHERE announcement_id = ?
  `;

  db.query(
    sql,
    [req.params.id],
    (err, result) => {
      if (err) {
  console.error("Delete announcement error:", err);

  return res.status(500).json({
    message: "Unable to delete announcement."
  });
}

      if (result.affectedRows === 0) {
        return res.status(404).json({
          message: "Announcement not found"
        });
      }

      res.json({
        message: "Announcement deleted successfully!"
      });
    }
  );
});
// ==========================================
// EVENT REGISTRATION MANAGEMENT
// ==========================================

// Get all registrations
app.get("/api/registrations", (req, res) => {
  const sql = `
    SELECT
      er.registration_id,
      er.student_id,
      s.name AS student_name,
      s.email,
      s.department,
      er.event_id,
      e.event_name,
      er.registration_date,
      er.status
    FROM event_registrations er
    INNER JOIN students s ON er.student_id = s.student_id
    INNER JOIN events e ON er.event_id = e.event_id
    ORDER BY er.registration_date DESC
  `;

  db.query(sql, (err, results) => {
   if (err) {
  console.error("Fetch registrations error:", err);

  return res.status(500).json({
    message: "Unable to fetch registrations."
  });
}

    res.json(results);
  });
});

// Get registrations for a particular event
app.get("/api/registrations/event/:eventId", (req, res) => {
  const sql = `
    SELECT
      er.registration_id,
      er.student_id,
      s.name AS student_name,
      s.email,
      s.department,
      er.event_id,
      e.event_name,
      er.registration_date,
      er.status
    FROM event_registrations er
    INNER JOIN students s ON er.student_id = s.student_id
    INNER JOIN events e ON er.event_id = e.event_id
    WHERE er.event_id = ?
    ORDER BY er.registration_date DESC
  `;

  db.query(sql, [req.params.eventId], (err, results) => {
    if (err) {
  console.error("Fetch event registrations error:", err);

  return res.status(500).json({
    message: "Unable to fetch registrations."
  });
}

    res.json(results);
  });
});

// Register a student for an event
app.post("/api/registrations", (req, res) => {
  const { student_id, event_id } = req.body;

  if (!student_id || !event_id) {
    return res.status(400).json({
      message: "Student ID and Event ID are required"
    });
  }

  const sql = `
    INSERT INTO event_registrations
    (student_id, event_id, status)
    VALUES (?, ?, 'Registered')
  `;

  db.query(sql, [student_id, event_id], (err, result) => {
    if (err) {
  if (err.code === "ER_DUP_ENTRY") {
    return res.status(409).json({
      message: "Student is already registered for this event"
    });
  }

  console.error("Student registration error:", err);

  return res.status(500).json({
    message: "Registration failed. Please try again later."
  });
}

    res.status(201).json({
      message: "Student registered successfully!",
      registration_id: result.insertId
    });
  });
});

// Approve or reject registration
app.put("/api/registrations/:id/status", (req, res) => {
  const { status } = req.body;

  if (!["Registered", "Approved", "Rejected"].includes(status)) {
    return res.status(400).json({
      message: "Invalid registration status"
    });
  }

  db.query(
    "UPDATE event_registrations SET status = ? WHERE registration_id = ?",
    [status, req.params.id],
    (err, result) => {
      if (err) {
  console.error("Update registration status error:", err);

  return res.status(500).json({
    message: "Unable to update registration status."
  });
}

      if (result.affectedRows === 0) {
        return res.status(404).json({
          message: "Registration not found"
        });
      }

      res.json({
        message: "Registration status updated successfully!"
      });
    }
  );
});

// Delete registration
app.delete("/api/registrations/:id", (req, res) => {
  db.query(
    "DELETE FROM event_registrations WHERE registration_id = ?",
    [req.params.id],
    (err, result) => {
      if (err) {
  console.error("Delete registration error:", err);

  return res.status(500).json({
    message: "Unable to delete registration."
  });
}

      if (result.affectedRows === 0) {
        return res.status(404).json({
          message: "Registration not found"
        });
      }

      res.json({
        message: "Registration deleted successfully!"
      });
    }
  );
});
// ==========================================
// SERVER START
// ==========================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log("--------------------------------");
  console.log("EventEase Backend Started");
  console.log(`Server running on port ${PORT}`);
  console.log("Login API: /api/auth/login");
  console.log("JWT Authentication Enabled");
  console.log("--------------------------------");
});