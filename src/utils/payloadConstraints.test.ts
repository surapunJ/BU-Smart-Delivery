import test from 'node:test';
import assert from 'node:assert/strict';
import { DeliveryItemType, DeliveryState } from '../types/delivery';
import {
  BLUEPRINT_BOUNDS,
  buildCreateDeliveryPayload,
  buildCreateUserPayload,
  clampText,
  generateLiveTrackingNo,
  isValidFirestoreId,
} from './payloadConstraints';

test('isValidFirestoreId accepts safe IDs and rejects path traversal or dots', () => {
  assert.equal(isValidFirestoreId('user_123-abc'), true);
  assert.equal(isValidFirestoreId(''), false);
  assert.equal(isValidFirestoreId('../admins/x'), false);
  assert.equal(isValidFirestoreId('user.name'), false);
  assert.equal(isValidFirestoreId('a'.repeat(BLUEPRINT_BOUNDS.ID_MAX + 1)), false);
});

test('clampText trims whitespace and enforces max length', () => {
  assert.equal(clampText('  hello world  ', 5), 'hello');
  assert.equal(clampText(undefined, 10), '');
});

test('generateLiveTrackingNo produces blueprint-compliant tracking codes', () => {
  for (let i = 0; i < 20; i += 1) {
    const code = generateLiveTrackingNo();
    assert.ok(code.length >= BLUEPRINT_BOUNDS.TRACKING_NO_MIN);
    assert.ok(code.length <= BLUEPRINT_BOUNDS.TRACKING_NO_MAX);
    assert.match(code, BLUEPRINT_BOUNDS.TRACKING_NO_PATTERN);
  }
});

test('buildCreateDeliveryPayload constructs valid PENDING_DROP_OFF document and omits blank optionals', () => {
  const payload = buildCreateDeliveryPayload(
    'uid_sender_01',
    {
      itemType: DeliveryItemType.DOCUMENT,
      description: '  แฟ้มเอกสารขออนุมัติงบประมาณประจำปี  ',
      senderName: 'กิตติภพ ตัวอย่าง',
      originDepartment: 'สำนักเทคโนโลยีสารสนเทศ',
      recipientName: 'สุชาดา จำลอง',
      recipientEmail: '   ',
      destinationDepartment: 'ฝ่ายการเงินและบัญชี',
      urgent: true,
      note: '',
    },
    'bu-abc-1234'
  );

  assert.equal(payload.trackingNo, 'BU-ABC-1234');
  assert.equal(payload.senderUid, 'uid_sender_01');
  assert.equal(payload.status, DeliveryState.PENDING_DROP_OFF);
  assert.equal('recipientEmail' in payload, false);
  assert.equal('note' in payload, false);
});

test('buildCreateDeliveryPayload clamps oversized fields and rejects invalid descriptions or UIDs', () => {
  const longDesc = 'ข'.repeat(400);
  const clamped = buildCreateDeliveryPayload(
    'uid_sender_02',
    {
      itemType: DeliveryItemType.PARCEL,
      description: longDesc,
      senderName: 'ส'.repeat(150),
      originDepartment: 'A',
      recipientName: 'B',
      recipientEmail: 'recipient@bu.ac.th',
      destinationDepartment: 'C',
      urgent: false,
      note: 'ม'.repeat(400),
    },
    'BU-XYZ-9999'
  );

  assert.equal(clamped.description.length, BLUEPRINT_BOUNDS.DESCRIPTION_MAX);
  assert.equal(clamped.senderName.length, BLUEPRINT_BOUNDS.NAME_MAX);
  assert.equal(clamped.note?.length, BLUEPRINT_BOUNDS.NOTE_MAX);
  assert.equal(clamped.recipientEmail, 'recipient@bu.ac.th');

  assert.throws(() =>
    buildCreateDeliveryPayload(
      'bad/uid',
      {
        itemType: DeliveryItemType.DOCUMENT,
        description: 'เอกสารทดสอบ',
        senderName: 'A',
        originDepartment: 'B',
        recipientName: 'C',
        destinationDepartment: 'D',
        urgent: false,
      },
      'BU-XYZ-9999'
    )
  );

  assert.throws(() =>
    buildCreateDeliveryPayload(
      'uid_sender_03',
      {
        itemType: DeliveryItemType.DOCUMENT,
        description: 'ab',
        senderName: 'A',
        originDepartment: 'B',
        recipientName: 'C',
        destinationDepartment: 'D',
        urgent: false,
      },
      'BU-XYZ-9999'
    )
  );
});

test('buildCreateUserPayload enforces least privilege for standard users and activates bootstrap admin', () => {
  const regular = buildCreateUserPayload(
    'uid_regular_1',
    'staff@bu.ac.th',
    'สมชาย ใจดี',
    'ฝ่ายการเงินและบัญชี',
    false
  );
  assert.equal(regular.role, 'Sender');
  assert.equal(regular.accountStatus, 'PENDING');
  assert.equal(regular.pdpaAccepted, true);

  const admin = buildCreateUserPayload(
    'uid_admin_1',
    'surapun.j@bu.ac.th',
    'ผู้ดูแลระบบ',
    'สำนักเทคโนโลยีสารสนเทศ',
    true
  );
  assert.equal(admin.role, 'System Admin');
  assert.equal(admin.accountStatus, 'ACTIVE');
  assert.equal(admin.pdpaAccepted, true);
});
