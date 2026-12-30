# STRIKE PROTOCOL — 3D Military Tactical FPS PvP (10 Operators)

เกมยิง 3D มุมมองบุคคลที่หนึ่ง (FPS) แนวทหาร เล่นได้ทันทีบนเบราว์เซอร์ด้วย **Three.js + Node.js WebSocket** รองรับทั้ง **PvP ออนไลน์/LAN** และ **บอททหารอัจฉริยะ** ในโหมด **Team Deathmatch (TDM)** และ **Free-For-All (FFA)**

## วิธีรันเกม
```bash
npm install
npm start
```
จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:3000` (หรือใช้ลิงก์ `LAN PvP` ที่แสดงในเทอร์มินัลเพื่อชวนเพื่อนในวง Wi-Fi/LAN เดียวกันมาดวล)

## 10 ตัวละครทหาร & 10 สกิลประจำตัว
1. **STRIKER** (`M4A1 Tactical`) — **Adrenaline Stim**: ฮีล +25, วิ่งไว +40%, รีโหลดไว +45%, ลดแรงดีด 50%
2. **BREACHER** (`M870 Combat`) — **M84 Flashbang**: ขว้างระเบิดแสงเด้งพื้น ทำให้ศัตรูตาพร่าและหูอื้อ
3. **GHOST** (`M24 SWS Sniper`) — **Recon Thermal Pulse**: สแกนเรดาร์ 45 ม. เห็นเงาความร้อนศัตรูทะลุกำแพงและควัน
4. **PHANTOM** (`MP5SD Suppressed`) — **Tactical Smoke & Cloak**: ปล่อยควันทึบบังสายตา/ป้อมปืน + พรางตัวกึ่งโปร่งแสง
5. **BASTION** (`SCAR-H Heavy`) — **Deployable Shield**: วางแผงโล่เหล็กกันกระสุน (HP 250) ด้านหน้า
6. **JUGGERNAUT** (`M249 SAW LMG`) — **Ballistic Armor**: เสริมเกราะชั่วคราว +80 และลดดาเมจที่ได้รับ 40%
7. **ENGINEER** (`UMP-45 Tactical`) — **Sentry Auto-Turret**: วางป้อมปืนอัตโนมัติ (HP 120) ล็อกเป้าและยิงศัตรูในระยะ 26 ม.
8. **SAPPER** (`AK-74M`) — **Remote C4 Charge**: กด `E` โยน C4 ติดพื้น/กำแพง กด `E` อีกครั้งจุดชนวนระเบิดระยะไกล
9. **MEDIC** (`AUG A3 Bullpup`) — **Field Med-Station**: วางสถานีพยาบาล ฮีลตัวเองและทีม +18 HP/วิ และล้างสถานะแฟลช/EMP
10. **CIPHER** (`Vector .45 PDW`) — **EMP Disruptor Pulse**: ปล่อยคลื่น EMP ทำลายป้อม/C4/จุดฮีล เจาะเกราะ ป่วนจอ และปิดสกิลศัตรู 5 วิ

## ปุ่มควบคุม
- `W A S D`: เดิน / เคลื่อนที่
- `Shift`: วิ่งไว (Sprint) | `Space`: กระโดด | `C` / `Ctrl`: หมอบ (Crouch)
- `คลิกซ้าย`: ยิง | `คลิกขวา`: เล็งศูนย์ (ADS / 4x Scope สำหรับ Ghost)
- `R`: รีโหลดกระสุน
- `E` หรือ `Q`: ใช้สกิลประจำตัว
- `B`: เปิดเมนูเปลี่ยนตัวละครทั้ง 10 ตัว
- `Tab`: ดูตารางคะแนน | `Esc`: เมนูตั้งค่าความไวเมาส์ เสียง เปลี่ยนโหมด/จำนวนบอท
