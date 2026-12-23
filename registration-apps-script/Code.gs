/**
 * CSI Wesley Church Palliwada — Christmas Celebration 2026
 * Unified Google Apps Script Web App (Feedback + Registration + Family Members)
 *
 * Existing Working Deployment URL:
 * https://script.google.com/macros/s/AKfycbxjznCHfJMBRZzRNi41UZVPUJyX3qrH45llen3PNluVEzValH8R9P5d8aZcnmGTJgyNIw/exec
 *
 * HOW TO UPDATE & REDEPLOY (keeps the exact same URL!):
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Replace Code.gs with this entire file and click Save.
 * 3. Click Deploy -> Manage deployments -> Edit (pencil icon).
 * 4. Change Version to "New version".
 * 5. Confirm Execute as: "Me" and Who has access: "Anyone".
 * 6. Click Deploy.
 *
 * IMPORTANT PRIVACY NOTE:
 * - Keep the Google Sheet sharing setting set to "Restricted" (never "Anyone with the link").
 * - doGet() exposes ZERO personal or children's data.
 *
 * Duplicate handling:
 * - Multiple registrations using the SAME mobile number or email ARE ALLOWED.
 * - Every new registration receives a unique Registration ID.
 * - Accidental double-submissions/retries are deduplicated strictly via Submission ID.
 *
 * Sheet tabs:
 *   - "Registration"   -> primary registrant records (existing legacy tab preserved as "Registration_Legacy" if needed)
 *   - "Family Members" -> associated family members linked by Registration ID
 *   - "Feedback"       -> existing feedback records (unchanged)
 */

var REGISTRATION_SHEET_NAME = 'Registration';
var LEGACY_REGISTRATION_PREFIX = 'Registration_Legacy';
var FAMILY_SHEET_NAME = 'Family Members';
var FEEDBACK_SHEET_NAME = 'Feedback';
var TIMEZONE = 'Asia/Kolkata';

var REGISTRATION_HEADERS = [
  'Timestamp',
  'Registration ID',
  'Full Name',
  'Date of Birth',
  'Mobile Number',
  'Email',
  'Location',
  'Marital Status',
  'Total Attendees',
  'Submission ID'
];

var FAMILY_HEADERS = [
  'Registration ID',
  'Family Member Name',
  'Relationship',
  'Date of Birth'
];

var FEEDBACK_HEADERS = [
  'Timestamp',
  'Overall Feedback',
  'Selected Feelings',
  'Feeling Details',
  'Testimony',
  'Improvement Suggestions'
];

var ALLOWED_FEELINGS = [
  'Blessed & Joyful',
  'Peaceful & Calm',
  'Inspired & Encouraged',
  'Spiritually Renewed',
  'Closer to God'
];

var ALLOWED_RELATIONSHIPS = [
  'Husband',
  'Wife',
  'Son',
  'Daughter',
  'Other'
];

var ALLOWED_MARITAL_STATUS = [
  'Married',
  'Unmarried'
];

var MAX_FAMILY_MEMBERS = 25;

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getOrCreateRegistrationSheet_() {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(REGISTRATION_SHEET_NAME);

  if (sheet && sheet.getLastRow() > 0) {
    var colCount = Math.max(sheet.getLastColumn(), 1);
    var firstRow = sheet.getRange(1, 1, 1, colCount).getValues()[0].map(function (v) {
      return String(v || '').trim();
    });
    var hasNewSchema = firstRow.indexOf('Registration ID') !== -1 &&
      firstRow.indexOf('Date of Birth') !== -1 &&
      firstRow.indexOf('Marital Status') !== -1 &&
      firstRow.indexOf('Total Attendees') !== -1;

    if (!hasNewSchema) {
      if (sheet.getLastRow() > 1) {
        // Preserve all existing records untouched by renaming legacy sheet once
        var backupName = LEGACY_REGISTRATION_PREFIX;
        var suffix = 2;
        while (ss.getSheetByName(backupName)) {
          backupName = LEGACY_REGISTRATION_PREFIX + '_' + suffix;
          suffix++;
        }
        sheet.setName(backupName);
        sheet = ss.insertSheet(REGISTRATION_SHEET_NAME);
      } else {
        sheet.clear();
      }
    }
  }

  if (!sheet) {
    sheet = ss.insertSheet(REGISTRATION_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(REGISTRATION_HEADERS);
    sheet.getRange(1, 1, 1, REGISTRATION_HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getOrCreateSheet_(name, headers, fallbackToFirst) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(name);
  if (!sheet && fallbackToFirst) {
    var sheets = ss.getSheets();
    for (var i = 0; i < sheets.length; i++) {
      var sName = sheets[i].getName();
      if (sName !== REGISTRATION_SHEET_NAME &&
          sName !== FAMILY_SHEET_NAME &&
          sName.indexOf(LEGACY_REGISTRATION_PREFIX) !== 0) {
        return sheets[i];
      }
    }
  }
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0 && headers && headers.length) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function safeCell_(value) {
  var str = String(value == null ? '' : value).trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function normalizeMobile_(raw) {
  var digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.indexOf('91') === 0) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.indexOf('0') === 0) {
    digits = digits.slice(1);
  }
  return digits;
}

function validateDob_(value) {
  var str = String(value || '').trim();
  if (!/^\d{2}-\d{2}-\d{4}$/.test(str)) {
    return 'Date of birth must be in DD-MM-YYYY format.';
  }
  var parts = str.split('-');
  var day = parseInt(parts[0], 10);
  var month = parseInt(parts[1], 10);
  var year = parseInt(parts[2], 10);

  if (year < 1900) return 'Enter a valid year (1900 or later).';
  if (month < 1 || month > 12) return 'Enter a valid month (01–12).';

  var candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return 'Enter a valid calendar date.';
  }

  var todayParts = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd').split('-');
  var todayNum = parseInt(todayParts[0], 10) * 10000 +
    parseInt(todayParts[1], 10) * 100 +
    parseInt(todayParts[2], 10);
  var candidateNum = year * 10000 + month * 100 + day;
  if (candidateNum > todayNum) {
    return 'Date of birth cannot be in the future.';
  }
  return '';
}

function generateUniqueRegistrationId_(existingIdsMap) {
  var datePart = Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMMdd');
  for (var attempt = 0; attempt < 20; attempt++) {
    var token = Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase();
    var id = 'REG-' + datePart + '-' + token;
    if (!existingIdsMap[id]) {
      return id;
    }
  }
  return 'REG-' + datePart + '-' + Date.now().toString(36).toUpperCase();
}

function textResponse_(msg) {
  return ContentService.createTextOutput(String(msg))
    .setMimeType(ContentService.MimeType.TEXT);
}

function handleRegistration_(params) {
  var submissionId = String(params.submissionId || params['Submission ID'] || '').trim().slice(0, 80);
  var fullName = String(params.fullName || params['Full Name'] || '').trim().slice(0, 140);
  var dob = String(params.dob || params['Date of Birth'] || '').trim().slice(0, 10);
  var mobile = normalizeMobile_(params.mobile || params['Mobile Number'] || '');
  var email = String(params.email || params['Email'] || params['Email ID'] || '').trim().slice(0, 160);
  var location = String(params.location || params['Location'] || params['Church / Location'] || '').trim().slice(0, 240);
  var maritalStatus = String(params.maritalStatus || params['Marital Status'] || '').trim();

  if (!fullName || !location) {
    return textResponse_('Required fields are missing.');
  }
  var dobErr = validateDob_(dob);
  if (dobErr) {
    return textResponse_(dobErr);
  }
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return textResponse_('Please enter a valid 10-digit Indian mobile number.');
  }
  if (!email) {
    return textResponse_('Email address is required.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return textResponse_('Please enter a valid email address.');
  }
  if (ALLOWED_MARITAL_STATUS.indexOf(maritalStatus) === -1) {
    return textResponse_('Please select Married or Unmarried.');
  }

  // Parse and validate family members strictly when Married is selected
  var validMembers = [];
  if (maritalStatus === 'Married') {
    var rawMembers = params.familyMembers || '';
    var parsedMembers = [];
    if (rawMembers) {
      try {
        var maybe = typeof rawMembers === 'string' ? JSON.parse(rawMembers) : rawMembers;
        if (Array.isArray(maybe)) parsedMembers = maybe;
      } catch (_err) {
        return textResponse_('Invalid family members data.');
      }
    }
    if (parsedMembers.length > MAX_FAMILY_MEMBERS) {
      return textResponse_('Maximum ' + MAX_FAMILY_MEMBERS + ' family members allowed.');
    }
    for (var m = 0; m < parsedMembers.length; m++) {
      var item = parsedMembers[m] || {};
      var mName = String(item.fullName || item.name || '').trim().slice(0, 140);
      var mRel = String(item.relationship || '').trim();
      var mDob = String(item.dob || '').trim().slice(0, 10);

      if (!mName) {
        return textResponse_('Family member ' + (m + 1) + ' full name is required.');
      }
      if (ALLOWED_RELATIONSHIPS.indexOf(mRel) === -1) {
        return textResponse_('Family member ' + (m + 1) + ' relationship is invalid.');
      }
      var mDobErr = validateDob_(mDob);
      if (mDobErr) {
        return textResponse_('Family member ' + (m + 1) + ': ' + mDobErr);
      }
      validMembers.push({
        fullName: mName,
        relationship: mRel,
        dob: mDob
      });
    }
  }

  var totalAttendees = 1 + validMembers.length;
  var regSheet = getOrCreateRegistrationSheet_();
  var lastRow = regSheet.getLastRow();

  // Deduplicate strictly by Submission ID (allow duplicate mobile numbers & emails!)
  var existingRegIds = {};
  if (lastRow > 1) {
    var existingRows = regSheet.getRange(2, 1, lastRow - 1, REGISTRATION_HEADERS.length).getValues();
    for (var i = 0; i < existingRows.length; i++) {
      var rowRegId = String(existingRows[i][1] || '').trim();
      var rowSubId = String(existingRows[i][9] || '').trim();
      if (rowRegId) existingRegIds[rowRegId] = true;
      if (submissionId && rowSubId === submissionId) {
        return textResponse_('Success');
      }
    }
  }

  var registrationId = generateUniqueRegistrationId_(existingRegIds);
  var now = new Date();
  var timestamp = String(params.timestamp || params['Timestamp'] || '').trim() ||
    Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd HH:mm:ss');

  regSheet.appendRow([
    safeCell_(timestamp),
    registrationId,
    safeCell_(fullName),
    "'" + dob,
    "'" + mobile,
    safeCell_(email),
    safeCell_(location),
    maritalStatus,
    totalAttendees,
    safeCell_(submissionId)
  ]);

  var primaryRowIndex = regSheet.getLastRow();

  if (validMembers.length > 0) {
    try {
      var famSheet = getOrCreateSheet_(FAMILY_SHEET_NAME, FAMILY_HEADERS, false);
      var famRows = validMembers.map(function (mem) {
        return [
          registrationId,
          safeCell_(mem.fullName),
          mem.relationship,
          "'" + mem.dob
        ];
      });
      var startRow = famSheet.getLastRow() + 1;
      famSheet.getRange(startRow, 1, famRows.length, FAMILY_HEADERS.length).setValues(famRows);
    } catch (famErr) {
      // Roll back primary registration row on partial write failure so retries stay clean
      try {
        regSheet.deleteRow(primaryRowIndex);
      } catch (_rbErr) {}
      throw famErr;
    }
  }

  return textResponse_('Success');
}

function handleFeedback_(params) {
  var overall = String(params.overall || params['Overall Feedback'] || '').trim();
  var testimony = String(params.testimony || params['Testimony'] || '-').trim();
  var suggestions = String(params.suggestions || params['Improvement Suggestions'] || '-').trim();
  var feelingDetails = String(params.feelingDetails || params['Feeling Details'] || '').trim();

  var rawFeelings = params.feelings || params['Selected Feelings'] || '';
  var parsedFeelings = [];
  if (rawFeelings) {
    try {
      var maybeArr = JSON.parse(rawFeelings);
      if (Array.isArray(maybeArr)) parsedFeelings = maybeArr;
    } catch (_err) {
      parsedFeelings = String(rawFeelings).split(',').map(function (s) { return s.trim(); });
    }
  }

  var validFeelings = [];
  for (var i = 0; i < parsedFeelings.length; i++) {
    var f = String(parsedFeelings[i] || '').trim();
    if (ALLOWED_FEELINGS.indexOf(f) !== -1 && validFeelings.indexOf(f) === -1) {
      validFeelings.push(f);
    }
  }

  if (!overall) {
    return textResponse_('Required fields are missing.');
  }
  if (validFeelings.length === 0) {
    return textResponse_('Invalid feelings');
  }

  var sheet = getOrCreateSheet_(FEEDBACK_SHEET_NAME, FEEDBACK_HEADERS, true);
  var now = new Date();
  var timestamp = String(params.timestamp || params['Timestamp'] || '').trim() ||
    Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd HH:mm:ss');

  sheet.appendRow([
    timestamp,
    safeCell_(overall),
    safeCell_(validFeelings.join(', ')),
    safeCell_(feelingDetails || validFeelings.join(', ')),
    safeCell_(testimony),
    safeCell_(suggestions)
  ]);

  return textResponse_('Success');
}

function doGet() {
  // Never expose personal data, family members, or children's DOBs publicly
  return ContentService.createTextOutput(JSON.stringify({
    ok: true,
    service: 'CSI Wesley Church Palliwada — Christmas 2026 (Feedback & Registration)'
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return textResponse_('Server is busy. Please try again in a moment.');
  }

  try {
    var params = (e && e.parameter) ? e.parameter : {};
    if (e && e.postData && e.postData.type && e.postData.type.indexOf('application/json') !== -1 && e.postData.contents) {
      var parsed = JSON.parse(e.postData.contents);
      Object.keys(parsed).forEach(function (key) {
        if (params[key] === undefined) params[key] = parsed[key];
      });
    }

    var type = String(params.type || '').trim().toLowerCase();
    if (type === 'registration') {
      return handleRegistration_(params);
    }
    return handleFeedback_(params);
  } catch (err) {
    return textResponse_('Unable to save submission: ' + (err && err.message ? err.message : 'Unexpected error'));
  } finally {
    lock.releaseLock();
  }
}
