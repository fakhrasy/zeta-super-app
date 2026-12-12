import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getInitials,
  validateEmail,
  validatePhone,
  validateRegistration,
  INITIAL_DEMO_ACCOUNTS,
} from './auth';

test('getInitials generates correct 2-letter uppercase initials', () => {
  assert.equal(getInitials('Fakhri Rasyid'), 'FR');
  assert.equal(getInitials('Budi Santoso'), 'BS');
  assert.equal(getInitials('Rahmat Hidayat'), 'RH');
  assert.equal(getInitials('Zeta'), 'ZE');
  assert.equal(getInitials(''), 'Z');
});

test('validateEmail checks standard email patterns accurately', () => {
  assert.equal(validateEmail('fakhrirasyid@gmail.com'), true);
  assert.equal(validateEmail('test@zeta.id'), true);
  assert.equal(validateEmail('invalid-email'), false);
  assert.equal(validateEmail('user@'), false);
  assert.equal(validateEmail('@domain.com'), false);
});

test('validatePhone checks valid Indonesian phone digit length', () => {
  assert.equal(validatePhone('081244119022'), true);
  assert.equal(validatePhone('0812-4411-9022'), true);
  assert.equal(validatePhone('085711904422'), true);
  assert.equal(validatePhone('123'), false); // too short
});

test('validateRegistration catches empty or mismatched fields', () => {
  const resultMismatch = validateRegistration({
    name: 'Fakhri Rasyid',
    email: 'fanny@example.com',
    phone: '081234567890',
    password: 'CHANGE_ME_DEMO_PASSWORD',
    confirmPassword: 'differentpassword',
    role: 'buyer',
    agreeTerms: true,
  });
  assert.equal(resultMismatch.isValid, false);
  assert.ok(resultMismatch.errors.confirmPassword);

  const resultShortPass = validateRegistration({
    name: 'Fakhri Rasyid',
    email: 'fanny@example.com',
    phone: '081234567890',
    password: '123',
    confirmPassword: '123',
    role: 'buyer',
    agreeTerms: true,
  });
  assert.equal(resultShortPass.isValid, false);
  assert.ok(resultShortPass.errors.password);

  const resultNoTerms = validateRegistration({
    name: 'Fakhri Rasyid',
    email: 'fanny@example.com',
    phone: '081234567890',
    password: 'CHANGE_ME_DEMO_PASSWORD',
    confirmPassword: 'CHANGE_ME_DEMO_PASSWORD',
    role: 'buyer',
    agreeTerms: false,
  });
  assert.equal(resultNoTerms.isValid, false);
  assert.ok(resultNoTerms.errors.agreeTerms);

  const resultValid = validateRegistration({
    name: 'Ahmad Dahlan',
    email: 'ahmad@example.com',
    phone: '081234567890',
    password: 'CHANGE_ME_DEMO_PASSWORD',
    confirmPassword: 'CHANGE_ME_DEMO_PASSWORD',
    role: 'buyer',
    agreeTerms: true,
  });
  assert.equal(resultValid.isValid, true);
});

test('INITIAL_DEMO_ACCOUNTS contains realistic Indonesian roles', () => {
  assert.equal(INITIAL_DEMO_ACCOUNTS.length, 4);
  const buyer = INITIAL_DEMO_ACCOUNTS.find((a) => a.role === 'buyer');
  const merchant = INITIAL_DEMO_ACCOUNTS.find((a) => a.role === 'merchant');
  const driver = INITIAL_DEMO_ACCOUNTS.find((a) => a.role === 'driver');
  const admin = INITIAL_DEMO_ACCOUNTS.find((a) => a.role === 'admin');

  assert.ok(buyer && buyer.email === 'fakhrirasyid@gmail.com');
  assert.ok(merchant && merchant.storeName === 'Dapur Zeta Spesial');
  assert.ok(driver && driver.vehicleInfo?.includes('Honda Vario'));
  assert.ok(admin && admin.role === 'admin');
});
