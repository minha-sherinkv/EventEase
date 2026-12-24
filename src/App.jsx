import { useEffect, useState } from "react";
import "./App.css";
import StudentPortal from "./StudentPortal";

const API = "https://eventease-backend-1qs0.onrender.com/api";

function AdminPortal() {
  const [token, setToken] = useState(() => localStorage.getItem("eventease_token"));
  const [admin, setAdmin] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("eventease_admin") || "null");
    } catch {
      return null;
    }
  });
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const [students, setStudents] = useState([]);
  const [studentForm, setStudentForm] = useState({
    name: "",
    email: "",
    department: "",
    nss_member: "1",
  });
  const [studentSaving, setStudentSaving] = useState(false);
  const [events, setEvents] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [certificateForm, setCertificateForm] = useState({
    student_id: "",
    event_id: "",
    certificate_name: "",
  });
  const [registrationForm, setRegistrationForm] = useState({
    student_id: "",
    event_id: "",
  });
  const [loading, setLoading] = useState(true);

  const [eventForm, setEventForm] = useState({
    event_name: "",
    description: "",
    event_date: "",
    venue: "",
  });

  const [announcementForm, setAnnouncementForm] = useState({
    title: "",
    message: "",
  });

  const [editingId, setEditingId] = useState(null);
  const [editingAnnouncementId, setEditingAnnouncementId] =
    useState(null);

  const [selectedEvent, setSelectedEvent] = useState("");
  const [attendance, setAttendance] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);

  // Send the saved JWT token with every protected API request.
  const apiFetch = (url, options = {}) => {
    const savedToken = localStorage.getItem("eventease_token");

    return fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        ...(savedToken
          ? { Authorization: `Bearer ${savedToken}` }
          : {}),
      },
    });
  };

  // FETCH DASHBOARD DATA

  const fetchData = async () => {
    try {
      const responses = await Promise.all([
        apiFetch(`${API}/students`),
        apiFetch(`${API}/events`),
        apiFetch(`${API}/announcements`),
        apiFetch(`${API}/registrations`),
        apiFetch(`${API}/certificates`),
      ]);

      for (const response of responses) {
        if (!response.ok) {
          throw new Error("Unable to load dashboard data.");
        }
      }

      const [studentData, eventData, announcementData, registrationData, certificateData] =
        await Promise.all(
          responses.map((response) => response.json())
        );

      setStudents(Array.isArray(studentData) ? studentData : []);
      setEvents(Array.isArray(eventData) ? eventData : []);
      setAnnouncements(
        Array.isArray(announcementData) ? announcementData : []
      );
      setRegistrations(
        Array.isArray(registrationData)
          ? registrationData
          : Array.isArray(registrationData?.value)
            ? registrationData.value
            : []
      );
      setCertificates(Array.isArray(certificateData) ? certificateData : []);

      // Load attendance for every event so dashboard analytics use saved records.
      const eventAttendance = await Promise.all(
        (Array.isArray(eventData) ? eventData : []).map(async (event) => {
          try {
            const attendanceResponse = await apiFetch(
              `${API}/attendance/${event.event_id}`
            );
            if (!attendanceResponse.ok) return [];
            const rows = await attendanceResponse.json();
            return (Array.isArray(rows) ? rows : []).map((row) => ({
              ...row,
              event_id: event.event_id,
              event_name: event.event_name,
              status:
                row.status === "Not Marked" ||
                row.attendance_status === "Not Marked"
                  ? ""
                  : row.status || row.attendance_status || "",
            }));
          } catch (attendanceError) {
            console.error("Attendance analytics error:", attendanceError);
            return [];
          }
        })
      );
      setAttendanceRecords(eventAttendance.flat());
    } catch (error) {
      console.error("Dashboard error:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchData();
    } else {
      setLoading(false);
    }
  }, [token]);

  const handleLoginChange = (e) => {
    setLoginForm((previous) => ({
      ...previous,
      [e.target.name]: e.target.value,
    }));
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError("");
    setLoginLoading(true);

    try {
      const response = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to sign in.");
      }

      localStorage.setItem("eventease_token", data.token);
      localStorage.setItem("eventease_admin", JSON.stringify(data.admin));
      setToken(data.token);
      setAdmin(data.admin);
      setLoginForm({ username: "", password: "" });
    } catch (error) {
      setLoginError(error.message || "Login failed. Please try again.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("eventease_token");
    localStorage.removeItem("eventease_admin");
    setToken(null);
    setAdmin(null);
    setStudents([]);
    setEvents([]);
    setAnnouncements([]);
    setRegistrations([]);
    setCertificates([]);
    setCertificateForm({ student_id: "", event_id: "", certificate_name: "" });
    setRegistrationForm({ student_id: "", event_id: "" });
    setAttendance([]);
    setAttendanceRecords([]);
    setSelectedEvent("");
  };

  // DASHBOARD STATISTICS

  const totalStudents = students.length;

  const nssMembers = students.filter(
    (student) => Number(student.nss_member) === 1
  ).length;

  const nonNssMembers = totalStudents - nssMembers;

  const markedAttendance = attendanceRecords.filter(
    (record) => record.status === "Present" || record.status === "Absent"
  );
  const overallPresent = markedAttendance.filter(
    (record) => record.status === "Present"
  ).length;
  const overallAbsent = markedAttendance.filter(
    (record) => record.status === "Absent"
  ).length;
  const overallAttendanceRate =
    markedAttendance.length > 0
      ? Math.round((overallPresent / markedAttendance.length) * 100)
      : 0;

  const eventAnalytics = events.map((event) => {
    const eventRows = markedAttendance.filter(
      (record) => String(record.event_id) === String(event.event_id)
    );
    const present = eventRows.filter(
      (record) => record.status === "Present"
    ).length;
    return {
      ...event,
      present,
      marked: eventRows.length,
      rate: eventRows.length ? Math.round((present / eventRows.length) * 100) : 0,
      registrations: registrations.filter(
        (registration) =>
          String(registration.event_id) === String(event.event_id)
      ).length,
    };
  });

  const studentAttendanceAnalytics = students.map((student) => {
    const studentRows = markedAttendance.filter(
      (record) => String(record.student_id) === String(student.student_id)
    );
    const present = studentRows.filter(
      (record) => record.status === "Present"
    ).length;
    const rate = studentRows.length
      ? Math.round((present / studentRows.length) * 100)
      : null;
    return { ...student, present, marked: studentRows.length, rate };
  });

  const lowAttendanceStudents = studentAttendanceAnalytics.filter(
    (student) => student.marked > 0 && student.rate < 75
  );

  // STUDENT MANAGEMENT

  const handleStudentChange = (e) => {
    setStudentForm((previous) => ({
      ...previous,
      [e.target.name]: e.target.value,
    }));
  };

  const handleStudentSubmit = async (e) => {
    e.preventDefault();
    setStudentSaving(true);

    try {
      const response = await apiFetch(`${API}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: studentForm.name.trim(),
          email: studentForm.email.trim().toLowerCase(),
          department: studentForm.department.trim(),
          nss_member: Number(studentForm.nss_member),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || "Unable to add student.");
      }

      alert(data.message || "Student added successfully!");
      setStudentForm({ name: "", email: "", department: "", nss_member: "1" });
      await fetchData();
    } catch (error) {
      alert(error.message || "Unable to add student. Please try again.");
    } finally {
      setStudentSaving(false);
    }
  };

  // EVENT MANAGEMENT

  const handleEventChange = (e) => {
    setEventForm({
      ...eventForm,
      [e.target.name]: e.target.value,
    });
  };

  const resetEventForm = () => {
    setEditingId(null);

    setEventForm({
      event_name: "",
      description: "",
      event_date: "",
      venue: "",
    });
  };

  const handleEventSubmit = async (e) => {
    e.preventDefault();

    const url = editingId
      ? `${API}/events/${editingId}`
      : `${API}/events`;

    try {
      const response = await apiFetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(eventForm),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || data.message || "Unable to save event."
        );
      }

      alert(data.message || "Event saved successfully!");

      resetEventForm();
      await fetchData();
    } catch (error) {
      alert(error.message);
    }
  };

  const handleEventEdit = (event) => {
    setEditingId(event.event_id);

    setEventForm({
      event_name: event.event_name || "",
      description: event.description || "",
      event_date: String(event.event_date).slice(0, 10),
      venue: event.venue || "",
    });

    document.getElementById("event-form")?.scrollIntoView({
      behavior: "smooth",
    });
  };

  const handleEventDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this event?")) {
      return;
    }

    try {
      const response = await apiFetch(`${API}/events/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.message || "Delete failed.");
      }

      alert(data.message || "Event deleted successfully!");

      if (String(selectedEvent) === String(id)) {
        setSelectedEvent("");
        setAttendance([]);
      }

      await fetchData();
    } catch (error) {
      alert(error.message);
    }
  };

  // ATTENDANCE MANAGEMENT

  const fetchAttendance = async (eventId) => {
    try {
      const response = await apiFetch(
        `${API}/attendance/${eventId}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load attendance.");
      }

      const formattedData = data.map((student) => ({
        ...student,
        status:
          student.status === "Not Marked" ||
          student.attendance_status === "Not Marked"
            ? ""
            : student.status || student.attendance_status || "",
      }));

      setAttendance(formattedData);
    } catch (error) {
      console.error(error);
      alert(error.message);
    }
  };

  const handleEventSelect = (e) => {
    const eventId = e.target.value;

    setSelectedEvent(eventId);
    setAttendance([]);

    if (eventId) {
      fetchAttendance(eventId);
    }
  };

  const handleAttendanceChange = (studentId, status) => {
    setAttendance((previous) =>
      previous.map((student) =>
        String(student.student_id) === String(studentId)
          ? { ...student, status }
          : student
      )
    );
  };

  const saveAttendance = async () => {
    if (!selectedEvent) {
      alert("Please select an event.");
      return;
    }

    if (attendance.length === 0) {
      alert("No students available.");
      return;
    }

    if (attendance.some((student) => !student.status)) {
      alert("Please mark attendance for every student.");
      return;
    }

    try {
      for (const student of attendance) {
        const response = await apiFetch(`${API}/attendance`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            student_id: student.student_id,
            event_id: selectedEvent,
            status: student.status,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error || data.message || "Unable to save attendance."
          );
        }
      }

      alert("Attendance saved successfully!");

      await fetchAttendance(selectedEvent);
    } catch (error) {
      alert(error.message);
    }
  };

  const presentCount = attendance.filter(
    (student) => student.status === "Present"
  ).length;

  const absentCount = attendance.filter(
    (student) => student.status === "Absent"
  ).length;

  const unmarkedCount = attendance.filter(
    (student) => !student.status
  ).length;

  const attendancePercentage =
    attendance.length > 0
      ? Math.round((presentCount / attendance.length) * 100)
      : 0;

  // ANNOUNCEMENT MANAGEMENT

  const handleAnnouncementChange = (e) => {
    setAnnouncementForm({
      ...announcementForm,
      [e.target.name]: e.target.value,
    });
  };

  const resetAnnouncementForm = () => {
    setEditingAnnouncementId(null);

    setAnnouncementForm({
      title: "",
      message: "",
    });
  };

  const handleAnnouncementSubmit = async (e) => {
    e.preventDefault();

    const url = editingAnnouncementId
      ? `${API}/announcements/${editingAnnouncementId}`
      : `${API}/announcements`;

    try {
      const response = await apiFetch(url, {
        method: editingAnnouncementId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(announcementForm),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            data.message ||
            "Unable to save announcement."
        );
      }

      alert(data.message || "Announcement published successfully!");

      resetAnnouncementForm();
      await fetchData();
    } catch (error) {
      alert(error.message);
    }
  };

  const handleAnnouncementEdit = (announcement) => {
    setEditingAnnouncementId(announcement.announcement_id);

    setAnnouncementForm({
      title: announcement.title || "",
      message: announcement.message || "",
    });

    document.getElementById("announcement-form")?.scrollIntoView({
      behavior: "smooth",
    });
  };

  const handleAnnouncementDelete = async (id) => {
    if (
      !window.confirm(
        "Are you sure you want to delete this announcement?"
      )
    ) {
      return;
    }

    try {
      const response = await apiFetch(
        `${API}/announcements/${id}`,
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || data.message || "Delete failed."
        );
      }

      alert(data.message || "Announcement deleted successfully!");

      await fetchData();
    } catch (error) {
      alert(error.message);
    }
  };

  // EVENT REGISTRATION MANAGEMENT

  const handleRegistrationChange = (e) => {
    setRegistrationForm((previous) => ({
      ...previous,
      [e.target.name]: e.target.value,
    }));
  };

  const handleRegistrationSubmit = async (e) => {
    e.preventDefault();

    if (!registrationForm.student_id || !registrationForm.event_id) {
      alert("Please select both a student and an event.");
      return;
    }

    try {
      const response = await apiFetch(`${API}/registrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: Number(registrationForm.student_id),
          event_id: Number(registrationForm.event_id),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || data.error || "Unable to register student.");
      }

      alert(data.message || "Student registered successfully!");
      setRegistrationForm({ student_id: "", event_id: "" });
      await fetchData();
    } catch (error) {
      alert(error.message);
    }
  };

  const handleRegistrationStatus = async (registrationId, status) => {
    try {
      const response = await apiFetch(`${API}/registrations/${registrationId}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || data.error || "Unable to update registration.");
      }

      await fetchData();
    } catch (error) {
      alert(error.message);
    }
  };

  const handleRegistrationDelete = async (registrationId) => {
    if (!window.confirm("Are you sure you want to delete this registration?")) {
      return;
    }

    try {
      const response = await apiFetch(`${API}/registrations/${registrationId}`, {
        method: "DELETE",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || data.error || "Unable to delete registration.");
      }

      alert(data.message || "Registration deleted successfully!");
      await fetchData();
    } catch (error) {
      alert(error.message);
    }
  };

  // CERTIFICATE MANAGEMENT

  const handleCertificateChange = (e) => {
    setCertificateForm((previous) => ({
      ...previous,
      [e.target.name]: e.target.value,
    }));
  };

  const handleCertificateSubmit = async (e) => {
    e.preventDefault();

    if (!certificateForm.student_id || !certificateForm.event_id || !certificateForm.certificate_name.trim()) {
      alert("Please select a student, select an event and enter a certificate name.");
      return;
    }

    try {
      const response = await apiFetch(`${API}/certificates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: Number(certificateForm.student_id),
          event_id: Number(certificateForm.event_id),
          certificate_name: certificateForm.certificate_name.trim(),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || "Unable to issue certificate.");
      }

      alert(`${data.message || "Certificate issued successfully!"}\nVerification code: ${data.verification_code || "Generated"}`);
      setCertificateForm({ student_id: "", event_id: "", certificate_name: "" });
      await fetchData();
    } catch (error) {
      alert(error.message);
    }
  };

  // LOGIN SCREEN

  if (!token) {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="login-brand-mark">E</div>
          <p className="login-eyebrow">NSS MANAGEMENT SYSTEM</p>
          <h1>Welcome to EventEase</h1>
          <p className="login-description">
            Sign in with your administrator account to manage students,
            events and attendance.
          </p>

          <form className="login-form" onSubmit={handleLogin}>
            <div className="login-field">
              <label htmlFor="login-username">Username</label>
              <input
                id="login-username"
                type="text"
                name="username"
                autoComplete="username"
                placeholder="Enter your username"
                value={loginForm.username}
                onChange={handleLoginChange}
                required
              />
            </div>

            <div className="login-field">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type="password"
                name="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={loginForm.password}
                onChange={handleLoginChange}
                required
              />
            </div>

            {loginError && (
              <p className="login-error" role="alert">{loginError}</p>
            )}

            <button className="login-submit" type="submit" disabled={loginLoading}>
              {loginLoading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="login-footer">EventEase · Admin Portal</p>
        </div>
      </div>
    );
  }

  // MAIN DASHBOARD

  return (
    <div className="dashboard">

      {/* SIDEBAR */}

      <aside className="sidebar">
        <h2>EventEase</h2>

        <nav>
          <a href="#dashboard">Dashboard</a>
          <a href="#analytics">Analytics</a>
          <a href="#low-attendance">Low Attendance Alerts</a>
          <a href="#students">Students</a>
          <a href="#events">Events</a>
          <a href="#attendance">Attendance</a>
          <a href="#announcements">Announcements</a>
          <a href="#registrations">Event Registrations</a>
          <a href="#certificates">Certificates</a>
        </nav>

        <div className="sidebar-bottom">
          <p>Admin Panel</p>
        </div>
      </aside>

      {/* MAIN CONTENT */}

      <main className="main-content">

        {/* TOPBAR */}

        <header className="topbar" id="dashboard">
          <div>
            <h1>Dashboard</h1>
            <p>Welcome to EventEase Management System</p>
          </div>

          <div className="admin-profile">
            <span>{admin?.username || "Administrator"}</span>
            <div className="avatar">A</div>
            <button type="button" className="logout-btn" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </header>

        {/* STATISTICS */}

        <section className="stats-grid">

          <div className="stat-card">
            <p>Total Students</p>
            <h2>{loading ? "..." : totalStudents}</h2>
            <span>Registered Students</span>
          </div>

          <div className="stat-card">
            <p>NSS Members</p>
            <h2>{loading ? "..." : nssMembers}</h2>
            <span>Active NSS Members</span>
          </div>

          <div className="stat-card">
            <p>Non-NSS Students</p>
            <h2>{loading ? "..." : nonNssMembers}</h2>
            <span>Other Students</span>
          </div>

          <div className="stat-card">
            <p>Total Events</p>
            <h2>{loading ? "..." : events.length}</h2>
            <span>Organized Events</span>
          </div>

        </section>

        {/* DASHBOARD ANALYTICS */}

        <section className="content-card analytics-section" id="analytics">
          <div className="section-header">
            <div>
              <h2>Dashboard Analytics</h2>
              <p>Overview of event participation and recorded attendance.</p>
            </div>
            <span className="section-tag">INSIGHTS</span>
          </div>

          <div className="analytics-summary-grid">
            <div className="analytics-summary-card">
              <span>Overall Attendance Rate</span>
              <strong>{loading ? "..." : `${overallAttendanceRate}%`}</strong>
              <small>Based on marked attendance records</small>
            </div>
            <div className="analytics-summary-card">
              <span>Present Records</span>
              <strong>{loading ? "..." : overallPresent}</strong>
              <small>Students marked present</small>
            </div>
            <div className="analytics-summary-card">
              <span>Absent Records</span>
              <strong>{loading ? "..." : overallAbsent}</strong>
              <small>Students marked absent</small>
            </div>
            <div className="analytics-summary-card">
              <span>Event Registrations</span>
              <strong>{loading ? "..." : registrations.length}</strong>
              <small>Total registration records</small>
            </div>
          </div>

          <div className="analytics-grid">
            <div className="analytics-panel">
              <h3>Attendance Overview</h3>
              <p className="analytics-help">Present and absent records across all events.</p>
              <div className="analytics-bar-row">
                <span>Present</span>
                <div className="analytics-track">
                  <div
                    className="analytics-fill present-fill"
                    style={{
                      width: `${markedAttendance.length ? (overallPresent / markedAttendance.length) * 100 : 0}%`,
                    }}
                  />
                </div>
                <strong>{overallPresent}</strong>
              </div>
              <div className="analytics-bar-row">
                <span>Absent</span>
                <div className="analytics-track">
                  <div
                    className="analytics-fill absent-fill"
                    style={{
                      width: `${markedAttendance.length ? (overallAbsent / markedAttendance.length) * 100 : 0}%`,
                    }}
                  />
                </div>
                <strong>{overallAbsent}</strong>
              </div>
              {markedAttendance.length === 0 && (
                <p className="empty-message">Attendance analytics will appear after attendance is marked.</p>
              )}
            </div>

            <div className="analytics-panel">
              <h3>Event Participation</h3>
              <p className="analytics-help">Registration count for each event.</p>
              {eventAnalytics.length === 0 ? (
                <p className="empty-message">No events available yet.</p>
              ) : (
                eventAnalytics.map((event) => {
                  const maxRegistrations = Math.max(
                    1,
                    ...eventAnalytics.map((item) => item.registrations)
                  );
                  return (
                    <div className="analytics-bar-row" key={event.event_id}>
                      <span className="analytics-event-label" title={event.event_name}>
                        {event.event_name}
                      </span>
                      <div className="analytics-track">
                        <div
                          className="analytics-fill registration-fill"
                          style={{
                            width: `${(event.registrations / maxRegistrations) * 100}%`,
                          }}
                        />
                      </div>
                      <strong>{event.registrations}</strong>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="table-heading analytics-table-heading">
            <div>
              <h3>Event-wise Attendance</h3>
              <p>Attendance rate calculated from marked records only.</p>
            </div>
          </div>
          {eventAnalytics.length === 0 ? (
            <p className="empty-message">No event data available.</p>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Registrations</th>
                    <th>Present</th>
                    <th>Marked Records</th>
                    <th>Attendance Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {eventAnalytics.map((event) => (
                    <tr key={event.event_id}>
                      <td className="event-name-cell">{event.event_name}</td>
                      <td>{event.registrations}</td>
                      <td>{event.present}</td>
                      <td>{event.marked}</td>
                      <td>
                        <span className="status active-status">
                          {event.marked ? `${event.rate}%` : "Not marked"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* LOW ATTENDANCE ALERTS */}

        <section className="content-card" id="low-attendance">
          <div className="section-header">
            <div>
              <h2>Low Attendance Alerts</h2>
              <p>Students whose recorded attendance is below 75%.</p>
            </div>
            <span className="section-tag">ATTENDANCE MONITOR</span>
          </div>

          {lowAttendanceStudents.length === 0 ? (
            <div className="attendance-alert-success">
              <strong>No low attendance alerts</strong>
              <p>
                {markedAttendance.length === 0
                  ? "Alerts will be calculated after attendance is marked."
                  : "All students with recorded attendance are currently at or above 75%."}
              </p>
            </div>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Student Name</th>
                    <th>Department</th>
                    <th>Present</th>
                    <th>Marked Events</th>
                    <th>Attendance</th>
                  </tr>
                </thead>
                <tbody>
                  {lowAttendanceStudents.map((student) => (
                    <tr key={student.student_id}>
                      <td>{student.student_id}</td>
                      <td className="event-name-cell">{student.name}</td>
                      <td>{student.department || "-"}</td>
                      <td>{student.present}</td>
                      <td>{student.marked}</td>
                      <td>
                        <span className="status inactive-status">
                          {student.rate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="analytics-note">
            Note: The alert uses a 75% threshold and excludes events where attendance has not been marked.
          </p>
        </section>

        {/* STUDENT MANAGEMENT */}

        <section className="content-card" id="students">

          <div className="section-header">
            <h2>Student Management</h2>
            <p>View registered student information.</p>
          </div>

          <form className="management-form" onSubmit={handleStudentSubmit}>
            <div className="form-title">
              <h3>Add New Student</h3>
              <p>Enter the student details to add them to the NSS database.</p>
            </div>

            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="student-name">Student Name</label>
                <input
                  id="student-name"
                  type="text"
                  name="name"
                  placeholder="Enter student name"
                  value={studentForm.name}
                  onChange={handleStudentChange}
                  maxLength="100"
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="student-email">Email</label>
                <input
                  id="student-email"
                  type="email"
                  name="email"
                  placeholder="Enter student email"
                  value={studentForm.email}
                  onChange={handleStudentChange}
                  maxLength="100"
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="student-department">Department</label>
                <input
                  id="student-department"
                  type="text"
                  name="department"
                  placeholder="e.g. IT, CSE, ECE"
                  value={studentForm.department}
                  onChange={handleStudentChange}
                  maxLength="50"
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="student-nss-membership">NSS Membership</label>
                <select
                  id="student-nss-membership"
                  name="nss_member"
                  value={studentForm.nss_member}
                  onChange={handleStudentChange}
                  required
                >
                  <option value="1">NSS Member</option>
                  <option value="0">Not an NSS Member</option>
                </select>
              </div>
            </div>

            <div className="form-actions">
              <button type="submit" className="primary-action" disabled={studentSaving}>
                {studentSaving ? "Adding Student..." : "Add Student"}
              </button>
            </div>
          </form>

          <div className="table-heading">
            <div>
              <h3>Registered Students</h3>
              <p>View the students currently registered in the system.</p>
            </div>
            <span className="event-count">{students.length} Students</span>
          </div>

          {loading ? (
            <p>Loading students...</p>
          ) : students.length === 0 ? (
            <p className="empty-message">No students found.</p>
          ) : (

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Department</th>
                    <th>NSS Membership</th>
                  </tr>
                </thead>

                <tbody>
                  {students.map((student) => (
                    <tr key={student.student_id}>
                      <td>{student.student_id}</td>
                      <td>{student.name}</td>
                      <td>{student.email}</td>
                      <td>{student.department}</td>
                      <td>
                        <span
                          className={
                            Number(student.nss_member) === 1
                              ? "status active-status"
                              : "status inactive-status"
                          }
                        >
                          {Number(student.nss_member) === 1
                            ? "Member"
                            : "Not a Member"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        </section>

        {/* EVENT MANAGEMENT */}

        <section
          className="content-card management-section"
          id="events"
        >

          <div className="section-header">
            <div>
              <h2>Event Management</h2>
              <p>Create, organize and manage college events.</p>
            </div>

            <span className="section-tag">EVENTS</span>
          </div>

          <form
            id="event-form"
            className="management-form"
            onSubmit={handleEventSubmit}
          >

            <div className="form-title">
              <h3>
                {editingId ? "Edit Event Details" : "Create New Event"}
              </h3>
              <p>Enter the details below to organize an event.</p>
            </div>

            <div className="form-grid">

              <div className="form-field">
                <label htmlFor="event_name">Event Name</label>
                <input
                  id="event_name"
                  type="text"
                  name="event_name"
                  placeholder="e.g. NSS Clean Campus"
                  value={eventForm.event_name}
                  onChange={handleEventChange}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="event_date">Event Date</label>
                <input
                  id="event_date"
                  type="date"
                  name="event_date"
                  value={eventForm.event_date}
                  onChange={handleEventChange}
                  required
                />
              </div>

              <div className="form-field full-width">
                <label htmlFor="description">
                  Event Description
                </label>
                <textarea
                  id="description"
                  name="description"
                  placeholder="Describe the event, its purpose and activities..."
                  value={eventForm.description}
                  onChange={handleEventChange}
                  rows="4"
                />
              </div>

              <div className="form-field full-width">
                <label htmlFor="venue">Event Venue</label>
                <input
                  id="venue"
                  type="text"
                  name="venue"
                  placeholder="Enter event location"
                  value={eventForm.venue}
                  onChange={handleEventChange}
                  required
                />
              </div>

            </div>

            <div className="form-actions">

              <button type="submit" className="primary-action">
                {editingId ? "Update Event" : "Create Event"}
              </button>

              {editingId && (
                <button
                  type="button"
                  className="secondary-action"
                  onClick={resetEventForm}
                >
                  Cancel
                </button>
              )}

            </div>

          </form>

          <div className="table-heading">
            <div>
              <h3>All Events</h3>
              <p>View and manage your organized events.</p>
            </div>

            <span className="event-count">
              {events.length} Events
            </span>
          </div>

          {events.length === 0 ? (
            <p className="empty-message">No events added yet.</p>
          ) : (

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Event Name</th>
                    <th>Date</th>
                    <th>Venue</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {events.map((event) => (
                    <tr key={event.event_id}>
                      <td>{event.event_id}</td>
                      <td className="event-name-cell">
                        {event.event_name}
                      </td>
                      <td>
                        {String(event.event_date).slice(0, 10)}
                      </td>
                      <td>{event.venue}</td>
                      <td>
                        <div className="event-actions">

                          <button
                            type="button"
                            className="edit-btn"
                            onClick={() => handleEventEdit(event)}
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="delete-btn"
                            onClick={() =>
                              handleEventDelete(event.event_id)
                            }
                          >
                            Delete
                          </button>

                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        </section>

        {/* ATTENDANCE MANAGEMENT */}

        <section
          className="content-card management-section"
          id="attendance"
        >

          <div className="section-header">
            <div>
              <h2>Attendance Management</h2>
              <p>Track and manage student event participation.</p>
            </div>

            <span className="section-tag">ATTENDANCE</span>
          </div>

          <div className="management-form">

            <div className="form-title">
              <h3>Select an Event</h3>
              <p>Choose an event to manage student attendance.</p>
            </div>

            <div className="form-field">
              <label htmlFor="attendance-event">Event</label>

              <select
                id="attendance-event"
                value={selectedEvent}
                onChange={handleEventSelect}
              >
                <option value="">-- Select an Event --</option>

                {events.map((event) => (
                  <option
                    key={event.event_id}
                    value={event.event_id}
                  >
                    {event.event_name}
                  </option>
                ))}
              </select>
            </div>

          </div>

          {selectedEvent && (
            <>

              {/* ATTENDANCE SUMMARY */}

              <div className="attendance-summary">

                <div className="attendance-stat">
                  <span>Present Students</span>
                  <strong>{presentCount}</strong>
                </div>

                <div className="attendance-stat">
                  <span>Absent Students</span>
                  <strong>{absentCount}</strong>
                </div>

                <div className="attendance-stat">
                  <span>Unmarked</span>
                  <strong>{unmarkedCount}</strong>
                </div>

                <div className="attendance-stat">
                  <span>Attendance Rate</span>
                  <strong>{attendancePercentage}%</strong>
                </div>

              </div>

              {/* STUDENT ATTENDANCE TABLE */}

              <div className="table-heading">
                <div>
                  <h3>Student Attendance Records</h3>
                  <p>
                    Select Present or Absent for every student.
                  </p>
                </div>
              </div>

              {attendance.length === 0 ? (
                <p className="empty-message">
                  No students available.
                </p>
              ) : (

                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Student Name</th>
                        <th>Department</th>
                        <th>Attendance Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {attendance.map((student) => (
                        <tr key={student.student_id}>
                          <td>{student.student_id}</td>

                          <td className="event-name-cell">
                            {student.name}
                          </td>

                          <td>{student.department}</td>

                          <td>
                            <select
                              className="attendance-select"
                              value={student.status}
                              onChange={(e) =>
                                handleAttendanceChange(
                                  student.student_id,
                                  e.target.value
                                )
                              }
                            >
                              <option value="">
                                Select Status
                              </option>

                              <option value="Present">
                                Present
                              </option>

                              <option value="Absent">
                                Absent
                              </option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* SAVE ATTENDANCE */}

              {attendance.length > 0 && (
                <div className="attendance-footer">

                  <p>
                    {unmarkedCount > 0
                      ? `${unmarkedCount} student(s) still need attendance marking.`
                      : "All student attendance records are ready to save."}
                  </p>

                  <button
                    type="button"
                    className="primary-action"
                    onClick={saveAttendance}
                    disabled={unmarkedCount > 0}
                  >
                    Save Attendance
                  </button>

                </div>
              )}

            </>
          )}

        </section>

        {/* ANNOUNCEMENTS MANAGEMENT */}

        <section
          className="content-card management-section"
          id="announcements"
        >

          <div className="section-header">
            <div>
              <h2>Announcements Management</h2>
              <p>Share important updates with NSS volunteers.</p>
            </div>

            <span className="section-tag">UPDATES</span>
          </div>

          <form
            id="announcement-form"
            className="management-form"
            onSubmit={handleAnnouncementSubmit}
          >

            <div className="form-title">
              <h3>
                {editingAnnouncementId
                  ? "Edit Announcement"
                  : "Create New Announcement"}
              </h3>

              <p>
                Add a title and message for your announcement.
              </p>
            </div>

            <div className="form-grid">

              <div className="form-field full-width">
                <label htmlFor="announcement-title">
                  Announcement Title
                </label>

                <input
                  id="announcement-title"
                  type="text"
                  name="title"
                  placeholder="e.g. NSS Volunteer Meeting"
                  value={announcementForm.title}
                  onChange={handleAnnouncementChange}
                  required
                />
              </div>

              <div className="form-field full-width">
                <label htmlFor="announcement-message">
                  Announcement Message
                </label>

                <textarea
                  id="announcement-message"
                  name="message"
                  placeholder="Write the announcement details here..."
                  value={announcementForm.message}
                  onChange={handleAnnouncementChange}
                  rows="5"
                  required
                />
              </div>

            </div>

            <div className="form-actions">

              <button type="submit" className="primary-action">
                {editingAnnouncementId
                  ? "Update Announcement"
                  : "Publish Announcement"}
              </button>

              {editingAnnouncementId && (
                <button
                  type="button"
                  className="secondary-action"
                  onClick={resetAnnouncementForm}
                >
                  Cancel
                </button>
              )}

            </div>

          </form>

          <div className="table-heading">
            <div>
              <h3>Published Announcements</h3>
              <p>Review, edit or remove published updates.</p>
            </div>

            <span className="event-count">
              {announcements.length} Announcements
            </span>
          </div>

          {announcements.length === 0 ? (
            <p className="empty-message">
              No announcements published yet.
            </p>
          ) : (

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Title</th>
                    <th>Message</th>
                    <th>Published Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {announcements.map((announcement) => (
                    <tr key={announcement.announcement_id}>
                      <td>{announcement.announcement_id}</td>

                      <td className="event-name-cell">
                        {announcement.title}
                      </td>

                      <td>{announcement.message}</td>

                      <td>
                        {announcement.created_at
                          ? new Date(
                              announcement.created_at
                            ).toLocaleDateString("en-IN")
                          : "-"}
                      </td>

                      <td>
                        <div className="event-actions">

                          <button
                            type="button"
                            className="edit-btn"
                            onClick={() =>
                              handleAnnouncementEdit(announcement)
                            }
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="delete-btn"
                            onClick={() =>
                              handleAnnouncementDelete(
                                announcement.announcement_id
                              )
                            }
                          >
                            Delete
                          </button>

                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        </section>

        {/* CERTIFICATE MANAGEMENT */}

        <section
          className="content-card management-section"
          id="certificates"
        >
          <div className="section-header">
            <div>
              <h2>Certificate Management</h2>
              <p>Issue and review certificates for student participation.</p>
            </div>
            <span className="section-tag">CERTIFICATES</span>
          </div>

          <form className="management-form" onSubmit={handleCertificateSubmit}>
            <div className="form-title">
              <h3>Issue a Certificate</h3>
              <p>Select the student and event, then enter the certificate title.</p>
            </div>

            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="certificate-student">Student</label>
                <select
                  id="certificate-student"
                  name="student_id"
                  value={certificateForm.student_id}
                  onChange={handleCertificateChange}
                  required
                >
                  <option value="">-- Select a Student --</option>
                  {students.map((student) => (
                    <option key={student.student_id} value={student.student_id}>
                      {student.name} (ID: {student.student_id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="certificate-event">Event</label>
                <select
                  id="certificate-event"
                  name="event_id"
                  value={certificateForm.event_id}
                  onChange={handleCertificateChange}
                  required
                >
                  <option value="">-- Select an Event --</option>
                  {events.map((event) => (
                    <option key={event.event_id} value={event.event_id}>
                      {event.event_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field full-width">
                <label htmlFor="certificate-name">Certificate Name</label>
                <input
                  id="certificate-name"
                  type="text"
                  name="certificate_name"
                  placeholder="e.g. Certificate of Participation"
                  value={certificateForm.certificate_name}
                  onChange={handleCertificateChange}
                  required
                />
              </div>
            </div>

            <div className="form-actions">
              <button type="submit" className="primary-action">
                Issue Certificate
              </button>
            </div>
          </form>

          <div className="table-heading">
            <div>
              <h3>Issued Certificates</h3>
              <p>Certificates issued to students and their verification codes.</p>
            </div>
            <span className="event-count">{certificates.length} Certificates</span>
          </div>

          {certificates.length === 0 ? (
            <p className="empty-message">No certificates issued yet.</p>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Student</th>
                    <th>Event</th>
                    <th>Certificate</th>
                    <th>Issued Date</th>
                    <th>Verification Code</th>
                    <th>File</th>
                  </tr>
                </thead>
                <tbody>
                  {certificates.map((certificate) => (
                    <tr key={certificate.certificate_id}>
                      <td>{certificate.certificate_id}</td>
                      <td>{certificate.student_name} ({certificate.student_id})</td>
                      <td>{certificate.event_name || "-"}</td>
                      <td>{certificate.certificate_name}</td>
                      <td>{certificate.issued_date ? new Date(certificate.issued_date).toLocaleDateString("en-IN") : "-"}</td>
                      <td>{certificate.verification_code}</td>
                      <td>
                        {certificate.certificate_url ? (
                          <a href={certificate.certificate_url} target="_blank" rel="noreferrer">View</a>
                        ) : (
                          <span>PDF pending</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* EVENT REGISTRATION MANAGEMENT */}

        <section
          className="content-card management-section"
          id="registrations"
        >
          <div className="section-header">
            <div>
              <h2>Event Registration Management</h2>
              <p>Register students for events and manage their registration status.</p>
            </div>
            <span className="section-tag">REGISTRATIONS</span>
          </div>

          <form className="management-form" onSubmit={handleRegistrationSubmit}>
            <div className="form-title">
              <h3>Register a Student</h3>
              <p>Select a student and an event to create a registration.</p>
            </div>

            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="registration-student">Student</label>
                <select
                  id="registration-student"
                  name="student_id"
                  value={registrationForm.student_id}
                  onChange={handleRegistrationChange}
                  required
                >
                  <option value="">-- Select a Student --</option>
                  {students.map((student) => (
                    <option key={student.student_id} value={student.student_id}>
                      {student.name} (ID: {student.student_id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="registration-event">Event</label>
                <select
                  id="registration-event"
                  name="event_id"
                  value={registrationForm.event_id}
                  onChange={handleRegistrationChange}
                  required
                >
                  <option value="">-- Select an Event --</option>
                  {events.map((event) => (
                    <option key={event.event_id} value={event.event_id}>
                      {event.event_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-actions">
              <button type="submit" className="primary-action">
                Register Student
              </button>
            </div>
          </form>

          <div className="table-heading">
            <div>
              <h3>All Event Registrations</h3>
              <p>Review registrations and approve or reject participation.</p>
            </div>
            <span className="event-count">{registrations.length} Registrations</span>
          </div>

          {registrations.length === 0 ? (
            <p className="empty-message">No event registrations found.</p>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Student</th>
                    <th>Department</th>
                    <th>Event</th>
                    <th>Registration Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {registrations.map((registration) => (
                    <tr key={registration.registration_id}>
                      <td>{registration.registration_id}</td>
                      <td className="event-name-cell">
                        {registration.student_name} ({registration.student_id})
                      </td>
                      <td>{registration.department || "-"}</td>
                      <td>{registration.event_name}</td>
                      <td>
                        {registration.registration_date
                          ? new Date(registration.registration_date).toLocaleDateString("en-IN")
                          : "-"}
                      </td>
                      <td>
                        <span className={`status ${registration.status === "Approved" ? "active-status" : registration.status === "Rejected" ? "inactive-status" : ""}`}>
                          {registration.status}
                        </span>
                      </td>
                      <td>
                        <div className="event-actions">
                          <button
                            type="button"
                            className="edit-btn"
                            onClick={() => handleRegistrationStatus(registration.registration_id, "Approved")}
                            disabled={registration.status === "Approved"}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="delete-btn"
                            onClick={() => handleRegistrationStatus(registration.registration_id, "Rejected")}
                            disabled={registration.status === "Rejected"}
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            className="delete-btn"
                            onClick={() => handleRegistrationDelete(registration.registration_id)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

      </main>
    </div>
  );
}

function App() {
  const currentPath = window.location.pathname;

  if (currentPath.startsWith("/student")) {
    return <StudentPortal />;
  }

  return <AdminPortal />;
}

export default App;
