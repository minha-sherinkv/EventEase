import React, { useState, useEffect } from "react";
import "./StudentPortal.css";

const API = "http://https://eventease-backend-1qs0.onrender.com/api/student/auth";

function StudentPortal() {
  const [page, setPage] = useState("login");

  const [loginForm, setLoginForm] = useState({
    email: "",
    password: "",
  });

  const [activationForm, setActivationForm] = useState({
    student_id: "",
    email: "",
    otp: "",
    password: "",
    confirmPassword: "",
  });

  const [student, setStudent] = useState(
  JSON.parse(localStorage.getItem("student") || "null")
);

const [token, setToken] = useState(
  localStorage.getItem("studentToken") || ""
);

const [events, setEvents] = useState([]);
const [eventsLoading, setEventsLoading] = useState(false);
const [eventsError, setEventsError] = useState("");
const [registrations, setRegistrations] = useState([]);
const [registrationsLoading, setRegistrationsLoading] = useState(false);
const [registrationsError, setRegistrationsError] = useState("");
useEffect(() => {
  if (!token) return;

  const fetchEvents = async () => {
    setEventsLoading(true);
    setEventsError("");

    try {
      const response = await fetch(
        "http://https://eventease-backend-1qs0.onrender.com/api/student/events",
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load events.");
      }

      setEvents(data);
    } catch (err) {
      setEventsError(err.message);
    } finally {
      setEventsLoading(false);
    }
  };

  fetchEvents();
}, [token]);
// FETCH STUDENT REGISTRATIONS

useEffect(() => {
  if (!token) return;

  const fetchRegistrations = async () => {
    setRegistrationsLoading(true);
    setRegistrationsError("");

    try {
      const response = await fetch(
        "http://https://eventease-backend-1qs0.onrender.com/api/student/registrations",
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to load registrations."
        );
      }

      setRegistrations(data);
    } catch (err) {
      setRegistrationsError(err.message);
    } finally {
      setRegistrationsLoading(false);
    }
  };

  fetchRegistrations();
}, [token]);
// FETCH STUDENT ANNOUNCEMENTS

const [announcements, setAnnouncements] = useState([]);
const [announcementsLoading, setAnnouncementsLoading] = useState(false);
const [announcementsError, setAnnouncementsError] = useState("");
// STUDENT ATTENDANCE

const [attendance, setAttendance] = useState([]);
const [attendanceLoading, setAttendanceLoading] = useState(false);
const [attendanceError, setAttendanceError] = useState("");

// STUDENT CERTIFICATES
const [certificates, setCertificates] = useState([]);
const [certificatesLoading, setCertificatesLoading] = useState(false);
const [certificatesError, setCertificatesError] = useState("");

useEffect(() => {
  if (!token) return;

  const fetchAnnouncements = async () => {
    setAnnouncementsLoading(true);
    setAnnouncementsError("");

    try {
      const response = await fetch(
        "http://https://eventease-backend-1qs0.onrender.com/api/student/announcements",
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to load announcements."
        );
      }

      setAnnouncements(data);

    } catch (err) {
      setAnnouncementsError(err.message);

    } finally {
      setAnnouncementsLoading(false);
    }
  };

  fetchAnnouncements();
}, [token]);
// FETCH STUDENT ATTENDANCE

useEffect(() => {
  if (!token) return;

  const fetchAttendance = async () => {
    setAttendanceLoading(true);
    setAttendanceError("");

    try {
      const response = await fetch(
        "http://https://eventease-backend-1qs0.onrender.com/api/student/attendance",
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to load attendance."
        );
      }

      setAttendance(data);

    } catch (err) {
      setAttendanceError(err.message);

    } finally {
      setAttendanceLoading(false);
    }
  };

  fetchAttendance();
}, [token]);

// FETCH STUDENT CERTIFICATES
useEffect(() => {
  if (!token) return;

  const fetchCertificates = async () => {
    setCertificatesLoading(true);
    setCertificatesError("");

    try {
      const response = await fetch(
        "http://https://eventease-backend-1qs0.onrender.com/api/student/certificates",
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load certificates.");
      }

      setCertificates(data);
    } catch (err) {
      setCertificatesError(err.message);
    } finally {
      setCertificatesLoading(false);
    }
  };

  fetchCertificates();
}, [token]);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleLoginChange = (e) => {
    setLoginForm({
      ...loginForm,
      [e.target.name]: e.target.value,
    });
  };

  const handleActivationChange = (e) => {
    setActivationForm({
      ...activationForm,
      [e.target.name]: e.target.value,
    });
  };

  // REQUEST OTP

  const requestOTP = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    setLoading(true);

    try {
      const response = await fetch(`${API}/request-otp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          student_id: activationForm.student_id,
          email: activationForm.email,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to send OTP.");
      }

      setMessage(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ACTIVATE ACCOUNT

  const activateAccount = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    if (activationForm.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (
      activationForm.password !==
      activationForm.confirmPassword
    ) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API}/activate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          student_id: activationForm.student_id,
          email: activationForm.email,
          otp: activationForm.otp,
          password: activationForm.password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Account activation failed.");
      }

      setMessage(data.message);

      setLoginForm({
        email: activationForm.email,
        password: "",
      });

      setPage("login");
      setActivationForm({
        student_id: "",
        email: "",
        otp: "",
        password: "",
        confirmPassword: "",
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // STUDENT LOGIN

  const handleLogin = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");
    setLoading(true);

    try {
      const response = await fetch(`${API}/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(loginForm),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Login failed.");
      }

      localStorage.setItem("studentToken", data.token);
      localStorage.setItem("student", JSON.stringify(data.student));

      setToken(data.token);
      setStudent(data.student);
      setMessage("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // LOGOUT

  const handleLogout = () => {
    localStorage.removeItem("studentToken");
    localStorage.removeItem("student");

    setToken("");
    setStudent(null);

    setLoginForm({
      email: "",
      password: "",
    });

    setPage("login");
    setMessage("");
    setError("");
  };

  // STUDENT DASHBOARD

  if (token && student) {
    return (
      <div className="student-dashboard">

        <aside className="student-sidebar">
          <h2>EventEase</h2>
          <p className="student-sidebar-label">STUDENT PORTAL</p>

          <nav>
            <a href="#student-home">Dashboard</a>
            <a href="#student-events">Upcoming Events</a>
            <a href="#student-registrations">My Registrations</a>
            <a href="#student-announcements">Announcements</a>
            <a href="#student-attendance">Attendance</a>
            <a href="#student-certificates">Certificates</a>
          </nav>

          <button
            className="student-logout"
            onClick={handleLogout}
          >
            Logout
          </button>
        </aside>

        <main className="student-main">

          <header className="student-topbar">
            <div>
              <h1>Student Dashboard</h1>
              <p>Welcome to your EventEase student portal.</p>
            </div>

            <div className="student-profile">
              <div className="student-avatar">
                {student.name?.charAt(0).toUpperCase()}
              </div>

              <span>{student.name}</span>
            </div>
          </header>

          <section className="student-welcome" id="student-home">
            <h2>Hello, {student.name}! 👋</h2>
            <p>
              Welcome to EventEase. Stay updated with NSS events,
              announcements and your participation.
            </p>
          </section>

          <section className="student-info-grid">
            <div className="student-info-card">
              <span>Student ID</span>
              <h3>{student.student_id}</h3>
            </div>

            <div className="student-info-card">
              <span>Department</span>
              <h3>{student.department || "Not available"}</h3>
            </div>

            <div className="student-info-card">
              <span>NSS Membership</span>
              <h3>{student.nss_member ? "Member" : "Non-member"}</h3>
            </div>
          </section>

          <section className="student-content-card" id="student-events">
  <h2>Upcoming Events</h2>

  {eventsLoading && <p>Loading upcoming events...</p>}

  {eventsError && (
    <p className="student-error-message">{eventsError}</p>
  )}

  {!eventsLoading && !eventsError && events.length === 0 && (
    <p>No upcoming events available.</p>
  )}

  <div className="student-events-grid">
    {events.map((event) => (
      <div className="student-info-card" key={event.event_id}>
        <h3>{event.event_name}</h3>

        <p>{event.description || "No description available."}</p>

        <p>
          <strong>Date:</strong>{" "}
          {new Date(event.event_date).toLocaleDateString("en-IN")}
        </p>

        <p>
          <strong>Venue:</strong> {event.venue}
        </p>
      </div>
    ))}
  </div>
</section>

          <section className="student-content-card" id="student-registrations">

  <h2>My Registrations</h2>

  {registrationsLoading && (
    <p>Loading your registrations...</p>
  )}

  {registrationsError && (
    <p className="student-error-message">
      {registrationsError}
    </p>
  )}

  {!registrationsLoading &&
    !registrationsError &&
    registrations.length === 0 && (
      <p>You haven't registered for any events yet.</p>
  )}

  <div className="student-events-grid">

    {registrations.map((item) => (
      <div
        className="student-info-card"
        key={item.registration_id}
      >

        <h3>{item.event_name}</h3>

        <p>
          <strong>Date:</strong>{" "}
          {new Date(item.event_date).toLocaleDateString("en-IN")}
        </p>

        <p>
          <strong>Venue:</strong> {item.venue}
        </p>

        <p>
          <strong>Registration Date:</strong>{" "}
          {new Date(item.registration_date).toLocaleDateString("en-IN")}
        </p>

        <p>
          <strong>Status:</strong> {item.status}
        </p>

      </div>
    ))}

  </div>

</section>

          <section
  className="student-content-card"
  id="student-announcements"
>
  <h2>Announcements</h2>

  {announcementsLoading && (
    <p>Loading announcements...</p>
  )}

  {announcementsError && (
    <p className="student-error-message">
      {announcementsError}
    </p>
  )}

  {!announcementsLoading &&
    !announcementsError &&
    announcements.length === 0 && (
      <p>No announcements available.</p>
    )}

  <div className="student-events-grid">
    {announcements.map((item) => (
      <div
        className="student-info-card"
        key={item.announcement_id}
      >
        <h3>{item.title}</h3>

        <p>{item.message}</p>

        <p>
          <strong>Published:</strong>{" "}
          {new Date(item.created_at).toLocaleDateString("en-IN")}
        </p>
      </div>
    ))}
  </div>
</section>

          <section className="student-content-card" id="student-attendance">
  <h2>My Attendance</h2>

  {attendanceLoading && <p>Loading your attendance...</p>}

  {attendanceError && (
    <p className="student-error-message">{attendanceError}</p>
  )}

  {!attendanceLoading && !attendanceError && attendance.length === 0 && (
    <p>No attendance records available.</p>
  )}

  <div className="student-events-grid">
    {attendance.map((item) => (
      <div className="student-info-card" key={item.attendance_id}>
        <h3>{item.event_name}</h3>

        <p>
          <strong>Event Date:</strong>{" "}
          {new Date(item.event_date).toLocaleDateString("en-IN")}
        </p>

        <p>
          <strong>Attendance Date:</strong>{" "}
          {new Date(item.attendance_date).toLocaleDateString("en-IN")}
        </p>

        <p>
          <strong>Status:</strong> {item.status}
        </p>
      </div>
    ))}
  </div>
</section>

          <section className="student-content-card" id="student-certificates">
            <h2>My Certificates</h2>

            {certificatesLoading && <p>Loading your certificates...</p>}

            {certificatesError && (
              <p className="student-error-message">{certificatesError}</p>
            )}

            {!certificatesLoading && !certificatesError && certificates.length === 0 && (
              <p>No certificates have been issued to you yet.</p>
            )}

            <div className="student-events-grid">
              {certificates.map((item) => (
                <div className="student-info-card" key={item.certificate_id}>
                  <h3>{item.certificate_name}</h3>
                  <p><strong>Event:</strong> {item.event_name || "Event not available"}</p>
                  <p>
                    <strong>Issued Date:</strong>{" "}
                    {item.issued_date
                      ? new Date(item.issued_date).toLocaleDateString("en-IN")
                      : "Not available"}
                  </p>
                  <p><strong>Verification Code:</strong> {item.verification_code}</p>
                  {item.certificate_url ? (
                    <a href={item.certificate_url} target="_blank" rel="noreferrer" download>
                      Download Certificate
                    </a>
                  ) : (
                    <p>PDF download will be available soon.</p>
                  )}
                </div>
              ))}
            </div>
          </section>

        </main>
      </div>
    );
  }

  // LOGIN AND ACTIVATION PAGES

  return (
    <div className="student-auth-page">

      <div className="student-auth-card">

        <div className="student-brand">
          <div className="student-brand-icon">E</div>
          <h1>EventEase</h1>
          <p>NSS MANAGEMENT SYSTEM</p>
        </div>

        {page === "login" ? (
          <>
            <h2>Student Login</h2>

            <p className="student-auth-description">
              Sign in to access your student dashboard.
            </p>

            <form onSubmit={handleLogin}>

              <label>Email Address</label>
              <input
                type="email"
                name="email"
                placeholder="Enter your registered email"
                value={loginForm.email}
                onChange={handleLoginChange}
                required
              />

              <label>Password</label>
              <input
                type="password"
                name="password"
                placeholder="Enter your password"
                value={loginForm.password}
                onChange={handleLoginChange}
                required
              />

              <button type="submit" disabled={loading}>
                {loading ? "Signing in..." : "Sign In"}
              </button>

            </form>

            <p className="student-switch-text">
              First time here?{" "}
              <button
                type="button"
                onClick={() => {
                  setPage("activate");
                  setError("");
                  setMessage("");
                }}
              >
                Activate Account
              </button>
            </p>
          </>
        ) : (
          <>
            <h2>Activate Student Account</h2>

            <p className="student-auth-description">
              Verify your student details using your registered
              college email.
            </p>

            <form onSubmit={activateAccount}>

              <label>Student ID</label>
              <input
                type="number"
                name="student_id"
                placeholder="Enter your student ID"
                value={activationForm.student_id}
                onChange={handleActivationChange}
                required
              />

              <label>Registered Email</label>
              <input
                type="email"
                name="email"
                placeholder="Enter your college email"
                value={activationForm.email}
                onChange={handleActivationChange}
                required
              />

              <button
                type="button"
                className="student-otp-button"
                onClick={requestOTP}
                disabled={loading}
              >
                {loading ? "Please wait..." : "Send OTP"}
              </button>

              <label>Email Verification OTP</label>
              <input
                type="text"
                name="otp"
                placeholder="Enter 6-digit OTP"
                maxLength="6"
                value={activationForm.otp}
                onChange={handleActivationChange}
                required
              />

              <label>Create Password</label>
              <input
                type="password"
                name="password"
                placeholder="Minimum 8 characters"
                value={activationForm.password}
                onChange={handleActivationChange}
                required
              />

              <label>Confirm Password</label>
              <input
                type="password"
                name="confirmPassword"
                placeholder="Re-enter your password"
                value={activationForm.confirmPassword}
                onChange={handleActivationChange}
                required
              />

              <button type="submit" disabled={loading}>
                {loading ? "Activating..." : "Activate Account"}
              </button>

            </form>

            <p className="student-switch-text">
              Already activated?{" "}
              <button
                type="button"
                onClick={() => {
                  setPage("login");
                  setError("");
                  setMessage("");
                }}
              >
                Student Login
              </button>
            </p>
          </>
        )}

        {message && (
          <p className="student-success-message">
            {message}
          </p>
        )}

        {error && (
          <p className="student-error-message" role="alert">
            {error}
          </p>
        )}

        <footer className="student-auth-footer">
          EventEase © 2026 · Student Portal
        </footer>

      </div>
    </div>
  );
}

export default StudentPortal;