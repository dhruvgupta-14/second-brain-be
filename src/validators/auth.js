import { z } from 'zod';

export const MIN_PASSWORD_LENGTH = 12;

/** Rules for choosing a NEW password. (Login only checks the field is present.) */
export const newPasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
  // bcrypt reads only the first 72 bytes; refuse longer passwords rather than truncate silently.
  .refine((v) => Buffer.byteLength(v) <= 72, {
    message: 'Use 72 bytes or fewer (accented and non-Latin characters count for more than one).',
  });

export const loginBody = z.object({
  // Capped so an attacker can't make the server hash megabytes per attempt.
  password: z.string().min(1, 'Enter your password.').max(256, 'That password is too long.'),
});

export const changePasswordBody = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.').max(256),
    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password.').max(256),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two new passwords do not match.',
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    path: ['newPassword'],
    message: 'Choose a password different from your current one.',
  });
