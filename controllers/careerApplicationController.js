import { randomUUID } from "crypto";
import CareerRole from "../models/CareerRole.js";
import JobApplication from "../models/JobApplication.js";
import { applyToCareerRoleSchema } from "../validators/careerApplicationValidators.js";
import { uploadResume } from "../utils/supabaseStorage.js";
import sendMail from "../utils/sendMail.js";

const CAREERS_INBOX = process.env.CAREERS_NOTIFY_EMAIL || "careers@maangco.com";

export const applyToCareerRole = async (req, res) => {
  try {
    const { roleId } = req.params;

    const role = await CareerRole.findByPk(roleId);
    if (!role || !role.active) {
      return res.status(404).json({ success: false, message: "This role is no longer open" });
    }

    const parsed = applyToCareerRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: parsed.error.errors[0].message });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Resume file is required" });
    }

    const { fullName, email, phone, linkedinUrl, coverNote } = parsed.data;

    const ext = (req.file.originalname.split(".").pop() || "pdf").toLowerCase();
    const storagePath = `resumes/${randomUUID()}.${ext}`;
    await uploadResume(req.file.buffer, storagePath, req.file.mimetype);

    const application = await JobApplication.create({
      careerRoleId: role.id,
      fullName,
      email,
      phone,
      linkedinUrl: linkedinUrl || null,
      coverNote: coverNote || null,
      resumePath: storagePath,
      resumeFileName: req.file.originalname,
      resumeSizeBytes: req.file.size,
    });

    // Best-effort HR notification — the resume is small enough (≤500KB) to
    // attach directly, so HR doesn't need an admin viewer to act on this yet.
    try {
      await sendMail({
        to: CAREERS_INBOX,
        subject: `New application: ${role.title} — ${fullName}`,
        html: `
          <p><strong>${fullName}</strong> applied for <strong>${role.title}</strong>.</p>
          <p>Email: ${email}<br/>Phone: ${phone}</p>
          ${linkedinUrl ? `<p>LinkedIn: <a href="${linkedinUrl}">${linkedinUrl}</a></p>` : ""}
          ${coverNote ? `<p>${coverNote.replace(/\n/g, "<br/>")}</p>` : ""}
          <p style="color:#888;font-size:12px;">Application ID: ${application.id}</p>
        `,
        attachments: [
          {
            name: req.file.originalname || "resume.pdf",
            content: req.file.buffer.toString("base64"),
          },
        ],
      });
    } catch (mailErr) {
      console.error("[CAREERS] Failed to notify HR:", mailErr.message);
    }

    return res.status(201).json({ success: true, message: "Application submitted" });
  } catch (err) {
    console.error("applyToCareerRole error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
