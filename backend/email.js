const nodemailer = require("nodemailer");
require("dotenv").config();

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_APP_PASSWORD,
  },
});

const sendOTPEmail = async (email, otp) => {
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to: email,
    subject: "EventEase - Email Verification OTP",
    html: `
      <div style="font-family: Arial; padding: 20px;">
        <h2>Welcome to EventEase!</h2>
        <p>Your email verification code is:</p>
        <h1 style="letter-spacing: 8px;">${otp}</h1>
        <p>This OTP expires in 5 minutes.</p>
        <p>Please do not share this code with anyone.</p>
      </div>
    `,
  });
};

module.exports = { sendOTPEmail };