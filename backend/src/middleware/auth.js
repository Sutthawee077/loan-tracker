const jwt = require('jsonwebtoken');

function authMiddleware(req, res, next) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(500).json({ error: 'ระบบยังไม่ได้ตั้งค่า JWT_SECRET ในไฟล์ .env' });
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'กรุณายืนยันรหัส PIN ก่อนเข้าใช้งาน' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'ไม่พบโทเค็นยืนยันตัวตน' });
  }

  try {
    const decoded = jwt.verify(token, secret);
    req.user = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณากรอกรหัส PIN ใหม่' });
  }
}

module.exports = authMiddleware;
