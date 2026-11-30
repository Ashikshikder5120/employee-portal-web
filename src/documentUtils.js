import Tesseract from 'tesseract.js';

// আরবি সংখ্যা (٠-٩) কে ইংরেজি সংখ্যায় (0-9) কনভার্ট করা (OCR-এর জন্য)
function arabicToEnglishDigits(str = '') {
  return str.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
}

// ইংরেজি সংখ্যা (0-9) কে আরবি সংখ্যায় (٠-٩) কনভার্ট করা (কার্ডে হুবহু দেখানোর জন্য)
function englishToArabicDigits(str = '') {
  return String(str).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
}

// তারিখ (YYYY/MM/DD বা DD/MM/YYYY) কে HTML input date (YYYY-MM-DD) ফরম্যাটে নেওয়া
function normalizeDate(dateStr) {
  if (!dateStr) return '';
  const clean = arabicToEnglishDigits(dateStr).replace(/[.]/g, '/').replace(/-/g, '/');
  const parts = clean.split('/');
  if (parts.length !== 3) return '';
  if (parts[0].length === 4) {
    return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
  }
  if (parts[2].length === 4) {
    return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
  }
  return '';
}

// HTML date (YYYY-MM-DD) কে কার্ডের ফরম্যাট (YYYY/MM/DD) আরবি সংখ্যায় নেওয়া
function formatCardDate(isoDate) {
  if (!isoDate) return '----/--/--';
  const d = isoDate.split('T')[0].replaceAll('-', '/');
  return englishToArabicDigits(d);
}

/* ==================== ১. ছবি থেকে অটো-স্ক্যান (Arabic + English OCR) ==================== */
export async function scanDocumentImage(file, docType) {
  // প্রথমবার আরবি+ইংরেজি ল্যাঙ্গুয়েজ ডেটা লোড হতে কয়েক সেকেন্ড সময় নিতে পারে
  const { data: { text } } = await Tesseract.recognize(file, 'ara+eng');
  const normalizedText = arabicToEnglishDigits(text);
  const extracted = {};

  // সব তারিখ খুঁজে বের করা (YYYY/MM/DD বা DD/MM/YYYY)
  const dateMatches = normalizedText.match(/\b(\d{4}[\/.-]\d{2}[\/.-]\d{2}|\d{2}[\/.-]\d{2}[\/.-]\d{4})\b/g) || [];
  const formattedDates = dateMatches.map(normalizeDate).filter(Boolean).sort();

  if (docType === 'digitalDoc') {
    // ১০ ডিজিটের Resident ID (সাধারণত 1 বা 2 দিয়ে শুরু)
    const idMatch = normalizedText.match(/\b[12]\d{9}\b/);
    if (idMatch) extracted.residentIdNumber = idMatch[0];

    // স্পন্সর কোড / Employer ID (সাধারণত 7 দিয়ে শুরু ১০ ডিজিট)
    const sponsorCodeMatch = normalizedText.match(/\b7\d{9}\b/);
    if (sponsorCodeMatch) extracted.sponsorCode = sponsorCodeMatch[0];

    // ইংরেজি নাম বের করা (বড় হাতের অক্ষরে ২ বা ততোধিক শব্দ, যেমন SAJID MOLLA)
    const engNameMatch = text.match(/\b[A-Z]{3,}(?:\s+[A-Z]{2,}){1,3}\b/);
    if (engNameMatch) extracted.fullName = engNameMatch[0].trim();

    // তারিখগুলো সাজানো: সবচেয়ে ছোট তারিখ = জন্ম তারিখ (DOB), সবচেয়ে বড় তারিখ = Expiry Date
    if (formattedDates.length >= 1) extracted.dateOfBirth = formattedDates[0];
    if (formattedDates.length >= 2) extracted.residentIdExpiryDate = formattedDates[formattedDates.length - 1];

    // জাতীয়তা ও ধর্ম শনাক্ত করা
    if (text.includes('بنجلاديش') || /BANGLADESH/i.test(text)) {
      extracted.birthCountry = 'Bangladesh';
    }
    if (text.includes('الاسلام') || /ISLAM/i.test(text)) {
      extracted.religion = 'Islam';
    }

    // স্পন্সরের নাম (اسم صاحب العمل এর পরের অংশ)
    const sponsorNameMatch = text.match(/صاحب العمل[:\s]+([^\n]+)/);
    if (sponsorNameMatch) {
      extracted.sponsorName = sponsorNameMatch[1].trim();
    }
  }

  if (docType === 'passport') {
    // পাসপোর্ট নম্বর (সাধারণত ১-২টি অক্ষর + ৭-৮টি সংখ্যা)
    const passMatch = normalizedText.match(/\b[A-Z]{1,2}\d{7,8}\b/);
    if (passMatch) extracted.passportNumber = passMatch[0];

    if (formattedDates.length >= 1) extracted.dateOfBirth = formattedDates[0];
    if (formattedDates.length >= 2) extracted.passportIssueDate = formattedDates[1];
    if (formattedDates.length >= 3) extracted.passportExpiryDate = formattedDates[2];
  }

  return extracted;
}

/* ==================== ২. হুবহু একই ডিজাইনে নতুন Resident ID (هوية مقيم) কার্ড তৈরি ==================== */
export async function generateDigitalDocFile(form) {
  const W = 1000;
  const H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // ১. কার্ডের ব্যাকগ্রাউন্ড (ক্রিম-গোল্ড ও হালকা সবুজ গ্রেডিয়েন্ট)
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#FCFBF5');
  bg.addColorStop(0.45, '#F9F5E3');
  bg.addColorStop(1, '#EFF4EA');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // ২. হালকা ওয়েভি সিকিউরিটি লাইন (Guilloche Pattern)
  ctx.save();
  ctx.strokeStyle = 'rgba(184, 165, 92, 0.14)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 120 + i * 28);
    ctx.bezierCurveTo(300, 70 + i * 28, 700, 170 + i * 28, W, 110 + i * 28);
    ctx.stroke();
  }
  ctx.restore();

  // ৩. মাঝখানের হালকা গোল্ডেন ওয়াটারমার্ক এমব্লেম
  ctx.save();
  ctx.translate(W * 0.56, H * 0.55);
  ctx.strokeStyle = 'rgba(184, 165, 92, 0.18)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, 175, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 145, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(184, 165, 92, 0.12)';
  ctx.font = 'bold 110px serif';
  ctx.textAlign = 'center';
  ctx.fillText('🌴', 0, 35);
  ctx.restore();

  // ৪. উপরের বামপাশ: هوية مقيم এবং رقم النسخة ١
  ctx.textAlign = 'left';
  ctx.fillStyle = '#A6903B';
  ctx.font = 'bold 34px "Segoe UI", Tahoma, sans-serif';
  ctx.fillText('هوية مقيم', 115, 78);

  ctx.fillStyle = '#9C8A4B';
  ctx.font = 'bold 22px "Segoe UI", Tahoma, sans-serif';
  ctx.fillText('رقم النسخة', 165, 130);
  ctx.fillStyle = '#222222';
  ctx.fillText(englishToArabicDigits('1'), 125, 130);

  // ৫. উপরের ডানপাশ: المملكة العربية السعودية + وزارة الداخلية + গোল্ডেন লোগো
  ctx.textAlign = 'right';
  ctx.fillStyle = '#B89E44';
  ctx.font = 'bold 28px "Segoe UI", Tahoma, sans-serif';
  ctx.fillText('المملكة العربية السعودية', 820, 72);
  ctx.font = 'bold 26px "Segoe UI", Tahoma, sans-serif';
  ctx.fillText('وزارة الداخلية', 790, 118);

  // গোল্ডেন সার্কুলার এমব্লেম (ডান কোণায়)
  ctx.save();
  ctx.translate(885, 85);
  const emblemGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 48);
  emblemGrad.addColorStop(0, '#F5E7A8');
  emblemGrad.addColorStop(1, '#B3983B');
  ctx.fillStyle = emblemGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8C7422';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8C7422';
  ctx.font = 'bold 30px serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚔', 0, 12);
  ctx.restore();

  // ৬. বামপাশে এমপ্লয়ীর ছবি
  const photoX = 65;
  const photoY = 175;
  const photoW = 240;
  const photoH = 290;

  if (form.photoUrl) {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = form.photoUrl;
      });
      ctx.drawImage(img, photoX, photoY, photoW, photoH);
    } catch {
      ctx.fillStyle = '#E5E7EB';
      ctx.fillRect(photoX, photoY, photoW, photoH);
    }
  } else {
    ctx.fillStyle = '#E5E7EB';
    ctx.fillRect(photoX, photoY, photoW, photoH);
  }
  ctx.strokeStyle = '#D1D5DB';
  ctx.lineWidth = 2;
  ctx.strokeRect(photoX, photoY, photoW, photoH);

  // ৭. বামপাশের নিচে QR বক্স + আরবি সতর্কবার্তা + বারকোড
  ctx.fillStyle = '#1F2937';
  ctx.fillRect(75, 490, 76, 76);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(83, 498, 60, 60);
  ctx.fillStyle = '#006B43';
  ctx.fillRect(102, 517, 22, 22);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 14px "Segoe UI", Tahoma, sans-serif';
  ctx.fillText('يجب التحقق', 295, 505);
  ctx.fillText('من الرمز السريع', 295, 525);
  ctx.fillText('قبل اعتماد', 295, 545);
  ctx.fillText('التعامل مع الهوية', 295, 565);

  // বারকোড
  ctx.fillStyle = '#111827';
  let bx = 95;
  const bars = [4, 2, 6, 2, 3, 5, 2, 4, 2, 6, 3, 2, 5, 2, 4, 3, 6, 2, 4, 2, 5, 3, 2, 4];
  bars.forEach((w, idx) => {
    if (idx % 2 === 0) ctx.fillRect(bx, 582, w, 26);
    bx += w + 3;
  });

  // ৮. ডানপাশে ইউজারের নাম ও সব তথ্য (RTL)
  ctx.textAlign = 'right';
  const fullNameUpper = (form.fullName || 'EMPLOYEE NAME').toUpperCase();

  // ইংরেজি নাম
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 30px "Segoe UI", Tahoma, sans-serif';
  ctx.fillText(fullNameUpper, 940, 225);

  // ২-কলামের তথ্য (ডান কলাম ও বাম কলাম)
  const labelColor = '#8C8570';
  const valColor = '#111827';

  const drawPair = (label, value, labelX, valX, y) => {
    ctx.fillStyle = labelColor;
    ctx.font = 'bold 18px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(label, labelX, y);
    ctx.fillStyle = valColor;
    ctx.font = 'bold 21px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(value || '-', valX, y);
  };

  // Row 1: رقم الهوية & تاريخ الانتهاء
  drawPair('رقم الهوية', englishToArabicDigits(form.residentIdNumber || '2631107279'), 940, 845, 285);
  drawPair('تاريخ الانتهاء', formatCardDate(form.residentIdExpiryDate), 600, 485, 285);

  // Row 2: تاريخ الميلاد & مكان الميلاد
  drawPair('تاريخ الميلاد', formatCardDate(form.dateOfBirth), 940, 825, 330);
  drawPair('مكان الميلاد', form.birthCountry || 'Bangladesh', 600, 485, 330);

  // Row 3: الجنسية & الديانة
  drawPair('الجنسية', form.birthCountry || 'Bangladesh', 940, 845, 375);
  drawPair('الديانة', form.religion || 'Islam', 600, 485, 375);

  // ফুল-উইডথ রো সমূহ
  drawPair('المهنة', 'عامل تحميل وتنزيل', 940, 845, 420);
  drawPair('هوية صاحب العمل', englishToArabicDigits(form.sponsorCode || '7050112353'), 940, 775, 462);
  drawPair('مكان الإصدار', 'موقع بوابة الوزارة الالكترونية', 940, 820, 504);
  drawPair('مكان العمل', form.birthCity || 'منطقة الرياض', 940, 825, 546);
  drawPair('اسم صاحب العمل', form.sponsorName || 'Company Sponsor', 940, 785, 588);

  // Canvas থেকে PNG File রিটার্ন করা
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      const generatedFile = new File([blob], `resident-id-${Date.now()}.png`, { type: 'image/png' });
      resolve(generatedFile);
    }, 'image/png');
  });
}

/* ==================== ৩. ডকুমেন্ট থেকে এমপ্লয়ীর ছবি অটো-ক্রপ করা ==================== */
export async function extractPhotoFromDocument(file) {
  const imgUrl = URL.createObjectURL(file);
  const img = new Image();

  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = imgUrl;
  });

  // পুরো ছবিটি টেম্পোরারি ক্যানভাসে আঁকা
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = img.width;
  tempCanvas.height = img.height;
  const tCtx = tempCanvas.getContext('2d');
  tCtx.drawImage(img, 0, 0);

  // স্ক্রিনশটের কালো বর্ডার বাদ দিয়ে মূল কার্ডের সীমানা (Bounding Box) খুঁজে বের করা
  const { data, width, height } = tCtx.getImageData(0, 0, img.width, img.height);
  let minX = width, minY = height, maxX = 0, maxY = 0;

  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      const i = (y * width + x) * 4;
      // উজ্জ্বল পিক্সেল (কার্ডের অংশ) শনাক্ত করা
      if (data[i] > 100 && data[i + 1] > 100 && data[i + 2] > 90) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // যদি বর্ডার ডিটেক্ট না হয়, তবে পুরো ছবিটিকেই কার্ড ধরা
  if (maxX <= minX || maxY <= minY) {
    minX = 0; minY = 0; maxX = width; maxY = height;
  }

  const cardW = maxX - minX;
  const cardH = maxY - minY;

  // কার্ডের বামপাশে থাকা এমপ্লয়ীর ছবির পজিশন (Resident ID কার্ডের স্ট্যান্ডার্ড মাপ)
  const cropX = minX + cardW * 0.065;
  const cropY = minY + cardH * 0.275;
  const cropW = cardW * 0.245;
  const cropH = cardH * 0.46;

  // ক্রপ করা ছবিটি নতুন ক্যানভাসে সেভ করা
  const outCanvas = document.createElement('canvas');
  outCanvas.width = 240;
  outCanvas.height = 290;
  const oCtx = outCanvas.getContext('2d');
  oCtx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, 240, 290);

  URL.revokeObjectURL(imgUrl);

  return new Promise((resolve) => {
    outCanvas.toBlob((blob) => {
      const photoFile = new File([blob], `auto-photo-${Date.now()}.png`, { type: 'image/png' });
      resolve(photoFile);
    }, 'image/png');
  });
}