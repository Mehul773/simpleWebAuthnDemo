import Joi from 'joi';

const objectIdSchema = Joi.string().hex().length(24);

export const registerVerifySchema = Joi.object({
  challengeId: objectIdSchema.required().messages({
    'any.required': 'challengeId is required.',
    'string.hex': 'Invalid challengeId format.',
    'string.length': 'Invalid challengeId format.',
  }),
  displayName: Joi.string().trim().min(1).max(80).default('My Passkey').messages({
    'string.max': 'Passkey name must be at most 80 characters.',
  }),
  // Keep .unknown(true) so optional WebAuthn fields pass through to
  // @simplewebauthn/server, which performs full spec & cryptographic validation.
  response: Joi.object({
    id: Joi.string().required(),
    rawId: Joi.string().required(),
    type: Joi.string().valid('public-key').required(),
    response: Joi.object({
      clientDataJSON: Joi.string().required(),
      attestationObject: Joi.string().required(),
    })
      .unknown(true)
      .required(),
  })
    .unknown(true)
    .required()
    .messages({
      'any.required': 'WebAuthn registration response is required.',
    }),
});

export const passkeyIdParamSchema = Joi.object({
  id: objectIdSchema.required().messages({
    'string.hex': 'Invalid passkey ID.',
    'string.length': 'Invalid passkey ID.',
  }),
});
