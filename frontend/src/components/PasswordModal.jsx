import React from 'react';
import { KeyRound } from 'lucide-react';
import { EntityFormModal } from './ui';

const strength = (value = '') =>
  value.length >= 8 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /[0-9]/.test(value)
    ? null
    : 'Use 8 or more characters with a capital letter, a small letter and a number.';

/**
 * Set a new password: from the profile (asks for the current one) or after an
 * emailed reset link (`isReset`).
 */
export default function PasswordModal({ isOpen, onClose, onSubmit, isReset = false }) {
  const fields = [
    ...(isReset
      ? []
      : [{ name: 'current', label: 'Current password', type: 'password', required: true }]),
    { name: 'next', label: 'New password', type: 'password', required: true, maxLength: 128, validate: strength },
    {
      name: 'confirm',
      label: 'Repeat new password',
      type: 'password',
      required: true,
      maxLength: 128,
      validate: (value, values) => (value === values.next ? null : 'The two passwords do not match.'),
    },
  ];

  return (
    <EntityFormModal
      isOpen={isOpen}
      onClose={onClose}
      title={isReset ? 'Set a new password' : 'Change password'}
      icon={<KeyRound className="w-5 h-5" aria-hidden="true" />}
      description={
        isReset
          ? 'Choose a new password for your account. Other devices will be signed out.'
          : 'Other devices will be signed out. If you have never set a password, sign out and use "Forgot password".'
      }
      fields={fields}
      onSubmit={onSubmit}
      submitLabel="Save password"
    />
  );
}
