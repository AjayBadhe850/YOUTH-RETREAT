/**
 * CSI Wesley Church Palliwada — Christmas Celebration 2026
 * Unified Google Apps Script Web App (Feedback + Registration)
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
 * Submissions are routed by `type`:
 *   - type = "registration" -> "Registration" sheet tab
 *   - type = "feedback" (or omitted) -> "Feedback" sheet tab (or first existing tab)
 */

var REGISTRATION_SHEET_NAME = 'Registration';
var FEEDBACK_SHEET_NAME = 'Feedback';
var TIMEZONE = 'Asia/Kolkata';

var REGISTRATION_HEADERS = [
  'Timestamp',
  'Submission ID',
  'Full Name',
  'Mobile Number',
  'Email ID',
  'Church / Location',
  'Attendee Count',
  'Notes'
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

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getOrCreateSheet_(name, headers, fallbackToFirst) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(name);
  if (!sheet && fallbackToFirst) {
    var sheets = ss.getSheets();
    if (sheets.length > 0 && sheets[0].getName() !== REGISTRATION_SHEET_NAME) {
      return sheets[0];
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

function textResponse_(msg) {
  return ContentService.createTextOutput(String(msg))
    .setMimeType(ContentService.MimeType.TEXT);
}

function handleRegistration_(params) {
  var submissionId = String(params.submissionId || params['Submission ID'] || '').trim().slice(0, 80);
  var fullName = String(params.fullName || params['Full Name'] || '').trim().slice(0, 140);
  var mobile = normalizeMobile_(params.mobile || params['Mobile Number'] || '');
  var email = String(params.email || params['Email ID'] || '').trim().slice(0, 160);
  var location = String(params.location || params['Church / Location'] || '').trim().slice(0, 240);
  var attendeesRaw = parseInt(params.attendees || params['Attendee Count'] || params['Number of Attendees'] || '1', 10);
  var attendees = (!isNaN(attendeesRaw) && attendeesRaw >= 1 && attendeesRaw <= 100) ? attendeesRaw : 0;
  var notes = String(params.notes || params['Notes'] || params['Prayer Request / Notes'] || '').trim().slice(0, 600);

  if (!fullName || !location) {
    return textResponse_('Required fields are missing.');
  }
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return textResponse_('Please enter a valid 10-digit Indian mobile number.');
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return textResponse_('Please enter a valid email address.');
  }
  if (!attendees) {
    return textResponse_('Attendee count must be between 1 and 100.');
  }

  var sheet = getOrCreateSheet_(REGISTRATION_SHEET_NAME, REGISTRATION_HEADERS, false);
  var lastRow = sheet.getLastRow();

  if (lastRow > 1) {
    var existing = sheet.getRange(2, 1, lastRow - 1, 4).getValues();
    for (var i = 0; i < existing.length; i++) {
      var existingSubId = String(existing[i][1] || '').trim();
      var existingMobile = normalizeMobile_(existing[i][3]);
      if (submissionId && existingSubId === submissionId) {
        return textResponse_('Success');
      }
      if (existingMobile && existingMobile === mobile) {
        return textResponse_('This mobile number is already registered.');
      }
    }
  }

  var now = new Date();
  var timestamp = String(params.timestamp || params['Timestamp'] || '').trim() ||
    Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd HH:mm:ss');

  sheet.appendRow([
    timestamp,
    safeCell_(submissionId),
    safeCell_(fullName),
    "'" + mobile,
    safeCell_(email),
    safeCell_(location),
    attendees,
    safeCell_(notes)
  ]);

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
