import { google } from "googleapis";
import Busboy from "busboy";

export const config = {
  api: {
    bodyParser: false, // 我們用 busboy 處理檔案
  },
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const busboy = Busboy({ headers: req.headers });
    let fileData = null;
    let fileName = null;
    let mimeType = null;

    busboy.on("file", (fieldname, file, filename, encoding, mimetype) => {
      fileName = filename;
      mimeType = mimetype;

      const chunks = [];
      file.on("data", (data) => chunks.push(data));
      file.on("end", () => {
        fileData = Buffer.concat(chunks);
      });
    });

    busboy.on("finish", async () => {
      if (!fileData) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      // 驗證 Google
      const auth = new google.auth.GoogleAuth({
        credentials: {
          client_email: process.env.GOOGLE_CLIENT_EMAIL,
          private_key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"),
        },
        scopes: ["https://www.googleapis.com/auth/drive.file"],
      });

      const drive = google.drive({ version: "v3", auth });

      // 上傳到 Google Drive
      const response = await drive.files.create({
        requestBody: {
          name: fileName,
          parents: [process.env.GOOGLE_DRIVE_FOLDER_ID],
        },
        media: {
          mimeType,
          body: Buffer.from(fileData),
        },
        fields: "id, webViewLink, webContentLink",
      });

      return res.status(200).json({
        success: true,
        fileId: response.data.id,
        viewLink: response.data.webViewLink,
        downloadLink: response.data.webContentLink,
      });
    });

    req.pipe(busboy);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Upload failed" });
  }
}
