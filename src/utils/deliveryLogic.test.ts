import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_DEMO_DELIVERIES } from '../data/mockDeliveries';
import { DeliveryItemType, DeliveryState } from '../types/delivery';
import {
  computeDashboardSummary,
  createDemoTrackingNo,
  filterDeliveries,
  getSuggestedNextStates,
  getAllowedNextStatesForRole,
  groupDeliveriesForHub,
  validateCreateDeliveryForm,
} from './deliveryLogic';

test('filterDeliveries matches tracking number case-insensitively', () => {
  const result = filterDeliveries(INITIAL_DEMO_DELIVERIES, {
    searchQuery: 'bu-demo-8492',
    statusFilter: 'ALL',
    typeFilter: 'ALL',
  });
  assert.equal(result.length, 1);
  assert.equal(result[0].trackingNo, 'BU-DEMO-8492');
});

test('filterDeliveries applies status and item type filters together', () => {
  const result = filterDeliveries(INITIAL_DEMO_DELIVERIES, {
    searchQuery: '',
    statusFilter: DeliveryState.DELIVERED,
    typeFilter: DeliveryItemType.PARCEL,
  });
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'del-02');
});

test('filterDeliveries returns empty array when no items match', () => {
  const result = filterDeliveries(INITIAL_DEMO_DELIVERIES, {
    searchQuery: 'NON-EXISTENT-9999',
    statusFilter: 'ALL',
    typeFilter: 'ALL',
  });
  assert.equal(result.length, 0);
});

test('computeDashboardSummary sums statuses accurately', () => {
  const summary = computeDashboardSummary(INITIAL_DEMO_DELIVERIES);
  assert.equal(summary.totalDemoItems, INITIAL_DEMO_DELIVERIES.length);
  assert.equal(summary.inHubCount, 4);
  assert.equal(summary.outForDeliveryCount, 1);
  assert.equal(summary.deliveredCount, 1);
  assert.equal(summary.issueCount, 2);
});

test('groupDeliveriesForHub distributes deliveries into workspace queues', () => {
  const queues = groupDeliveriesForHub(INITIAL_DEMO_DELIVERIES);
  assert.equal(queues.incoming.length, 2);
  assert.equal(queues.sorting.length, 1);
  assert.equal(queues.ready.length, 1);
  assert.equal(queues.dispatched.length, 3);
});

test('validateCreateDeliveryForm catches empty fields and identical departments', () => {
  const emptyErrors = validateCreateDeliveryForm({
    itemType: DeliveryItemType.DOCUMENT,
    description: 'ab',
    senderName: '',
    originDepartment: 'A',
    recipientName: '',
    destinationDepartment: 'A',
    urgent: false,
  });
  assert.ok(emptyErrors.description);
  assert.ok(emptyErrors.senderName);
  assert.ok(emptyErrors.recipientName);
  assert.ok(emptyErrors.destinationDepartment);

  const validErrors = validateCreateDeliveryForm({
    itemType: DeliveryItemType.PARCEL,
    description: 'แฟ้มเอกสารสรุปรายงานการประชุม',
    senderName: 'กิตติภพ ตัวอย่าง',
    originDepartment: 'สำนักเทคโนโลยีสารสนเทศ (ตัวอย่าง)',
    recipientName: 'สุชาดา จำลอง',
    recipientEmail: 'recipient@bu.ac.th',
    destinationDepartment: 'ฝ่ายการเงินและบัญชี (ตัวอย่าง)',
    urgent: true,
  });
  assert.deepEqual(validErrors, {});
});

test('getSuggestedNextStates returns expected Central Hub transitions', () => {
  assert.deepEqual(getSuggestedNextStates(DeliveryState.PENDING_DROP_OFF), [
    DeliveryState.RECEIVED_AT_HUB,
    DeliveryState.CANCELLED,
  ]);
  assert.deepEqual(getSuggestedNextStates(DeliveryState.DELIVERED), []);
});

test('createDemoTrackingNo produces BU-DEMO-prefixed code', () => {
  const code = createDemoTrackingNo(8);
  assert.match(code, /^BU-DEMO-\d{4}$/);
});


test('role-based transitions never expose DELIVERED and enforce workflow order', () => {
  assert.deepEqual(getAllowedNextStatesForRole(DeliveryState.PENDING_DROP_OFF, 'Hub Staff', false), [DeliveryState.RECEIVED_AT_HUB]);
  assert.deepEqual(getAllowedNextStatesForRole(DeliveryState.PENDING_DROP_OFF, 'Sender', true), [DeliveryState.CANCELLED]);
  assert.deepEqual(getAllowedNextStatesForRole(DeliveryState.OUT_FOR_DELIVERY, 'Delivery Staff', false), [DeliveryState.DELIVERY_FAILED]);
  assert.equal(getAllowedNextStatesForRole(DeliveryState.OUT_FOR_DELIVERY, 'System Admin', false).includes(DeliveryState.DELIVERED), false);
  assert.deepEqual(getAllowedNextStatesForRole(DeliveryState.DELIVERED, 'System Admin', false), []);
});
