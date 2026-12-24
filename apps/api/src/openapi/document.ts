import {
  createOperatorRequestSchema,
  driverRecordSchema,
  driverRecordsPageSchema,
  operatorRecordSchema,
  operatorRecordsPageSchema,
  recordsQuerySchema,
  updateDriverRequestSchema,
  updateOperatorRequestSchema,
  updateVehicleRequestSchema,
  vehicleRecordSchema,
  vehicleRecordsPageSchema,
  authSessionSchema,
  bookingSchema,
  codeSentResponseSchema,
  driverCodeRequestSchema,
  driverCodeVerifySchema,
  driverRegisterRequestSchema,
  errorResponseSchema,
  jeepSchema,
  licenceDecisionSchema,
  licenceDetailSchema,
  licenceQueuePageSchema,
  licenceQueueQuerySchema,
  licenceResubmitRequestSchema,
  operatorOptionSchema,
  parkPackSchema,
  parkPackVersionSchema,
  parkRulesSchema,
  registerJeepRequestSchema,
  sessionsQuerySchema,
  sessionsResponseSchema,
  passwordLoginRequestSchema,
  updateRulesRequestSchema,
  visitorRegisterRequestSchema,
  healthReportSchema,
  meResponseSchema,
  refreshRequestSchema,
} from '@wildoralk/shared'
import { z } from 'zod'
import { createDocument } from 'zod-openapi'

const json = <T>(schema: T) => ({ 'application/json': { schema } })
const errorResponse = (description: string) => ({ description, content: json(errorResponseSchema) })

const adminOnly = {
  '401': errorResponse('Not signed in.'),
  '403': errorResponse('Not an admin.'),
}
const approvedDriverOnly = {
  '401': errorResponse('Not signed in.'),
  '403': errorResponse('FORBIDDEN (not a driver) or LICENCE_NOT_APPROVED.'),
}
const recordIdPath = z.object({ id: z.uuid() })

/** GET one page. */
function listRecords(operationId: string, summary: string, page: z.ZodType) {
  return {
    tags: ['Admin: records'],
    operationId,
    summary,
    security: [{ bearerAuth: [] }],
    requestParams: { query: recordsQuerySchema },
    responses: { '200': { description: 'One page.', content: json(page) }, ...adminOnly },
  }
}

/** GET one record and PUT one record. */
function oneRecord(name: string, rules: string, record: z.ZodType, edit: z.ZodType) {
  const shared = {
    tags: ['Admin: records'],
    security: [{ bearerAuth: [] }],
    requestParams: { path: recordIdPath },
  }
  const ok = { description: 'The record.', content: json(record) }
  return {
    get: {
      ...shared,
      operationId: `get${name}Record`,
      summary: `One ${name.toLowerCase()} record`,
      responses: { '200': ok, '404': errorResponse('NOT_FOUND.'), ...adminOnly },
    },
    put: {
      ...shared,
      operationId: `update${name}Record`,
      summary: `Edit a ${name.toLowerCase()} record (audited)`,
      description: `${rules} Send the \`version\` you loaded.`,
      requestBody: { content: json(edit) },
      responses: {
        '200': ok,
        '400': errorResponse('VALIDATION_FAILED, with each wrong field.'),
        '404': errorResponse('NOT_FOUND.'),
        '409': errorResponse('CONFLICT: saved by somebody else, a duplicate, or still in use.'),
        ...adminOnly,
      },
    },
  }
}

const driverIdPath = z.object({ driverId: z.uuid() })

/**
 * The OpenAPI 3.1 description of the WildoraLK API, generated from the same Zod schemas the
 * API and apps use. When a module adds an endpoint, it adds its path here.
 */
export function createOpenApiDocument() {
  return createDocument({
    openapi: '3.1.0',
    info: {
      title: 'WildoraLK API',
      version: '0.9.0',
      description:
        'Core API for the WildoraLK driver app, visitor app and admin console. Feature endpoints live under /api/v1. ' +
        'Send the access token as `Authorization: Bearer <token>`.',
    },
    servers: [{ url: 'http://localhost:4000', description: 'Local development' }],
    tags: [
      { name: 'System', description: 'Health and documentation' },
      { name: 'Auth', description: 'Sessions, tokens and the signed-in user (M1)' },
      { name: 'Driver sign-in', description: 'Driver sign-up and SMS code sign-in (US01)' },
      { name: 'Visitor and admin sign-in', description: 'Email and password (M1 task)' },
      { name: 'Park sessions', description: 'Places left and jeep bookings (US03)' },
      { name: 'Park pack', description: 'Roads, limits and rules for dead spots (US08)' },
      { name: 'Admin: licences', description: 'Licence queue, decisions and jeeps (US02)' },
      { name: 'Admin: records', description: 'Drivers, jeeps and operators (US02)' },
      { name: 'Admin: rules', description: 'Caps, turn length, speed limits, capacity (US18)' },
    ],
    paths: {
      '/health': {
        get: {
          tags: ['System'],
          operationId: 'getHealth',
          summary: 'Check the API and database',
          responses: {
            '200': {
              description: 'API and database are working.',
              content: json(healthReportSchema),
            },
            '503': {
              description: 'The API is running but cannot reach the database.',
              content: json(healthReportSchema),
            },
          },
        },
      },
      '/api/v1/auth/refresh': {
        post: {
          tags: ['Auth'],
          operationId: 'refreshSession',
          summary: 'Get a new access token (and a new refresh token)',
          description:
            'Web apps send no body: the refresh token comes from the httpOnly cookie and the new one is set as a cookie. ' +
            'The driver app sends `refreshToken` in the body and gets the new one in the body. Each refresh token works once.',
          requestBody: { content: json(refreshRequestSchema) },
          responses: {
            '200': { description: 'New session.', content: json(authSessionSchema) },
            '401': errorResponse('Missing, expired, revoked or reused refresh token.'),
          },
        },
      },
      '/api/v1/auth/logout': {
        post: {
          tags: ['Auth'],
          operationId: 'logout',
          summary: 'End this session (revokes the refresh token)',
          requestBody: { content: json(refreshRequestSchema) },
          responses: { '204': { description: 'Signed out.' } },
        },
      },
      '/api/v1/me': {
        get: {
          tags: ['Auth'],
          operationId: 'getMe',
          summary: 'The signed-in user, plus licence status for drivers',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': { description: 'The signed-in user.', content: json(meResponseSchema) },
            '401': errorResponse('Missing or invalid access token.'),
          },
        },
      },
      '/api/v1/auth/driver/register': {
        post: {
          tags: ['Driver sign-in'],
          operationId: 'registerDriver',
          summary: 'Sign up as a driver (account starts as pending) and get an SMS code',
          description:
            'Phone, licence and permit numbers are normalised (e.g. "077 123 4567" becomes "+94771234567"). ' +
            'In development the code is printed in the API terminal instead of being texted.',
          requestBody: { content: json(driverRegisterRequestSchema) },
          responses: {
            '201': {
              description: 'Account created; code sent.',
              content: json(codeSentResponseSchema),
            },
            '400': errorResponse('VALIDATION_FAILED, with the invalid fields listed.'),
            '409': errorResponse('LICENCE_TAKEN or PHONE_TAKEN.'),
            '429': errorResponse('RATE_LIMITED: too many sign-ups from this address.'),
          },
        },
      },
      '/api/v1/auth/driver/request-code': {
        post: {
          tags: ['Driver sign-in'],
          operationId: 'requestDriverCode',
          summary: 'Text a sign-in code to a registered driver',
          description:
            'Always answers 202, whether or not the number has an account, so it cannot be used to find registered numbers. ' +
            'A new code is sent at most every 45 seconds and 5 times an hour per number.',
          requestBody: { content: json(driverCodeRequestSchema) },
          responses: {
            '202': { description: 'Request accepted.', content: json(codeSentResponseSchema) },
            '400': errorResponse('VALIDATION_FAILED.'),
            '429': errorResponse('RATE_LIMITED.'),
          },
        },
      },
      '/api/v1/auth/driver/verify-code': {
        post: {
          tags: ['Driver sign-in'],
          operationId: 'verifyDriverCode',
          summary: 'Exchange the SMS code for a session',
          description:
            'The newest code for the number works once, for 5 minutes, with 5 tries. The refresh token is returned in the body.',
          requestBody: { content: json(driverCodeVerifySchema) },
          responses: {
            '200': { description: 'Signed in.', content: json(authSessionSchema) },
            '400': errorResponse('CODE_INVALID (tries left in the message) or CODE_EXPIRED.'),
            '429': errorResponse('RATE_LIMITED.'),
          },
        },
      },
      '/api/v1/auth/visitor/register': {
        post: {
          tags: ['Visitor and admin sign-in'],
          operationId: 'registerVisitor',
          summary: 'Create a visitor account and sign in',
          description:
            'Passwords need at least 15 characters and nothing else (NIST SP 800-63B Rev. 4). ' +
            'The refresh token is set as an httpOnly cookie; it is never in the body.',
          requestBody: { content: json(visitorRegisterRequestSchema) },
          responses: {
            '201': { description: 'Account created; signed in.', content: json(authSessionSchema) },
            '400': errorResponse('VALIDATION_FAILED.'),
            '409': errorResponse('EMAIL_TAKEN.'),
            '429': errorResponse('RATE_LIMITED.'),
          },
        },
      },
      '/api/v1/auth/visitor/login': {
        post: {
          tags: ['Visitor and admin sign-in'],
          operationId: 'loginVisitor',
          summary: 'Visitor sign-in with email and password',
          requestBody: { content: json(passwordLoginRequestSchema) },
          responses: {
            '200': {
              description: 'Signed in (refresh cookie set).',
              content: json(authSessionSchema),
            },
            '401': errorResponse('INVALID_CREDENTIALS, the same for a wrong email or password.'),
            '429': errorResponse('RATE_LIMITED.'),
          },
        },
      },
      '/api/v1/auth/admin/login': {
        post: {
          tags: ['Visitor and admin sign-in'],
          operationId: 'loginAdmin',
          summary: 'Admin console sign-in (audited)',
          description:
            'Admins are created only with `npm run admin:create`; there is no admin sign-up endpoint. ' +
            'Limited to 5 attempts per 15 minutes per IP address.',
          requestBody: { content: json(passwordLoginRequestSchema) },
          responses: {
            '200': {
              description: 'Signed in (refresh cookie set).',
              content: json(authSessionSchema),
            },
            '401': errorResponse('INVALID_CREDENTIALS.'),
            '429': errorResponse('RATE_LIMITED.'),
          },
        },
      },
      '/api/v1/drivers/me/licence': {
        put: {
          tags: ['Driver sign-in'],
          operationId: 'resubmitLicence',
          summary: 'Correct licence details while pending, or resubmit after a rejection',
          security: [{ bearerAuth: [] }],
          requestBody: { content: json(licenceResubmitRequestSchema) },
          responses: {
            '200': { description: 'Saved; status is pending.', content: json(meResponseSchema) },
            '401': errorResponse('Not signed in.'),
            '403': errorResponse('Not a driver.'),
            '409': errorResponse(
              'LICENCE_TAKEN, or CONFLICT if the licence is approved or suspended.',
            ),
          },
        },
      },
      '/api/v1/sessions': {
        get: {
          tags: ['Park sessions'],
          operationId: 'getSessions',
          summary: 'Sessions on a date, with the places left',
          description: 'From today up to 6 days ahead. `myBookingId` is set if you hold a place.',
          security: [{ bearerAuth: [] }],
          requestParams: { query: sessionsQuerySchema },
          responses: {
            '200': { description: 'The sessions.', content: json(sessionsResponseSchema) },
            '400': errorResponse('VALIDATION_FAILED: not a date, or outside the booking window.'),
            ...approvedDriverOnly,
          },
        },
      },
      '/api/v1/sessions/{sessionId}/bookings': {
        post: {
          tags: ['Park sessions'],
          operationId: 'bookSession',
          summary: 'Book your jeep into a session',
          security: [{ bearerAuth: [] }],
          requestParams: { path: z.object({ sessionId: z.uuid() }) },
          responses: {
            '201': { description: 'Booked.', content: json(bookingSchema) },
            '404': errorResponse('NOT_FOUND.'),
            '409': errorResponse('SESSION_FULL, SESSION_CLOSED, ALREADY_BOOKED or CONFLICT.'),
            ...approvedDriverOnly,
          },
        },
      },
      '/api/v1/drivers/me/bookings': {
        get: {
          tags: ['Park sessions'],
          operationId: 'getMyBookings',
          summary: 'Your bookings for sessions that have not started',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': { description: 'Soonest first.', content: json(z.array(bookingSchema)) },
            ...approvedDriverOnly,
          },
        },
      },
      '/api/v1/drivers/me/bookings/{bookingId}': {
        delete: {
          tags: ['Park sessions'],
          operationId: 'cancelBooking',
          summary: 'Cancel before the session starts; the place is free at once',
          security: [{ bearerAuth: [] }],
          requestParams: { path: z.object({ bookingId: z.uuid() }) },
          responses: {
            '204': { description: 'Cancelled (also if it already was).' },
            '404': errorResponse('NOT_FOUND, also for bookings of other drivers.'),
            '409': errorResponse('SESSION_CLOSED: the session has started.'),
            ...approvedDriverOnly,
          },
        },
      },
      '/api/v1/park-pack/version': {
        get: {
          tags: ['Park pack'],
          operationId: 'getParkPackVersion',
          summary: 'The current version, to see whether a saved pack is out of date',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': { description: 'The version.', content: json(parkPackVersionSchema) },
            ...approvedDriverOnly,
          },
        },
      },
      '/api/v1/park-pack': {
        get: {
          tags: ['Park pack'],
          operationId: 'getParkPack',
          summary: 'Download the park pack (compressed)',
          description:
            'Roads and the signal map are GeoJSON: longitude first, then latitude. ' +
            'The signal map is empty until US23.',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': { description: 'The pack.', content: json(parkPackSchema) },
            '409': errorResponse('CONFLICT: no session booked for today or later.'),
            ...approvedDriverOnly,
          },
        },
      },
      '/api/v1/admin/licence-requests': {
        get: {
          tags: ['Admin: licences'],
          operationId: 'getLicenceQueue',
          summary: 'Licence requests by status, one page at a time',
          description:
            'Pending requests come oldest first; the other statuses come newest decision first. ' +
            '`search` matches the name, phone, licence or permit number.',
          security: [{ bearerAuth: [] }],
          requestParams: { query: licenceQueueQuerySchema },
          responses: {
            '200': { description: 'One page.', content: json(licenceQueuePageSchema) },
            ...adminOnly,
          },
        },
      },
      '/api/v1/admin/licence-requests/{driverId}': {
        get: {
          tags: ['Admin: licences'],
          operationId: 'getLicenceDetail',
          summary: 'Everything needed to decide: details, matching jeep and history',
          security: [{ bearerAuth: [] }],
          requestParams: { path: driverIdPath },
          responses: {
            '200': { description: 'The request.', content: json(licenceDetailSchema) },
            '404': errorResponse('NOT_FOUND.'),
            ...adminOnly,
          },
        },
        patch: {
          tags: ['Admin: licences'],
          operationId: 'decideLicence',
          summary: 'Approve, reject, suspend or reinstate (audited; the driver is texted)',
          description:
            'Approving needs all four checks, the expiry date and a registered jeep with the same permit number. ' +
            'Rejecting and suspending need a reason. `reviewed` repeats the details the admin saw: ' +
            'if the driver changed them in the meantime the decision is refused.',
          security: [{ bearerAuth: [] }],
          requestParams: { path: driverIdPath },
          requestBody: { content: json(licenceDecisionSchema) },
          responses: {
            '200': { description: 'Saved.', content: json(licenceDetailSchema) },
            '400': errorResponse('VALIDATION_FAILED: missing check or reason, or expired licence.'),
            '404': errorResponse('NOT_FOUND.'),
            '409': errorResponse('CONFLICT: already decided, details changed, or no such jeep.'),
            ...adminOnly,
          },
        },
      },
      '/api/v1/admin/drivers': {
        get: listRecords('listDrivers', 'All drivers, by name', driverRecordsPageSchema),
      },
      '/api/v1/admin/drivers/{id}': oneRecord(
        'Driver',
        'A new jeep also moves the upcoming bookings. A new phone number signs the driver out.',
        driverRecordSchema,
        updateDriverRequestSchema,
      ),
      '/api/v1/admin/vehicles/{id}': oneRecord(
        'Jeep',
        'A jeep that an approved driver uses cannot be retired.',
        vehicleRecordSchema,
        updateVehicleRequestSchema,
      ),
      '/api/v1/admin/operators': {
        get: listRecords('listOperators', 'All operators, by name', operatorRecordsPageSchema),
        post: {
          tags: ['Admin: records'],
          operationId: 'createOperator',
          summary: 'Add an operator (audited)',
          security: [{ bearerAuth: [] }],
          requestBody: { content: json(createOperatorRequestSchema) },
          responses: {
            '201': { description: 'Created.', content: json(operatorRecordSchema) },
            '400': errorResponse('VALIDATION_FAILED, for example no account with that phone.'),
            '409': errorResponse('CONFLICT: the permit number is already used.'),
            ...adminOnly,
          },
        },
      },
      '/api/v1/admin/operators/{id}': oneRecord(
        'Operator',
        'Suspending an operator does not suspend its drivers.',
        operatorRecordSchema,
        updateOperatorRequestSchema,
      ),
      '/api/v1/admin/rules': {
        get: {
          tags: ['Admin: rules'],
          operationId: 'getRules',
          summary: 'All park rules, their version, and what the last save changed',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': { description: 'The rules.', content: json(parkRulesSchema) },
            ...adminOnly,
          },
        },
        put: {
          tags: ['Admin: rules'],
          operationId: 'updateRules',
          summary: 'Save the rules (audited; the version goes up by one)',
          description:
            'Send every rule with the `version` you loaded. Nothing is saved unless every value is in range. ' +
            'Caps and turn lengths apply to new sightings only; session capacity applies to sessions that have not started.',
          security: [{ bearerAuth: [] }],
          requestBody: { content: json(updateRulesRequestSchema) },
          responses: {
            '200': { description: 'Saved.', content: json(parkRulesSchema) },
            '400': errorResponse('VALIDATION_FAILED, with each field that is out of range.'),
            '409': errorResponse('CONFLICT: another admin saved since you loaded the rules.'),
            ...adminOnly,
          },
        },
      },
      '/api/v1/admin/operator-options': {
        get: {
          tags: ['Admin: licences'],
          operationId: 'getOperatorOptions',
          summary: 'Operators a jeep can be registered under',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': { description: 'Sorted by name.', content: json(z.array(operatorOptionSchema)) },
            ...adminOnly,
          },
        },
      },
      '/api/v1/admin/vehicles': {
        get: listRecords('listJeeps', 'All jeeps, by registration', vehicleRecordsPageSchema),
        post: {
          tags: ['Admin: licences'],
          operationId: 'registerJeep',
          summary: 'Register a jeep (operatorId null = independent driver)',
          security: [{ bearerAuth: [] }],
          requestBody: { content: json(registerJeepRequestSchema) },
          responses: {
            '201': { description: 'Registered.', content: json(jeepSchema) },
            '400': errorResponse('VALIDATION_FAILED.'),
            '409': errorResponse('CONFLICT: registration or permit number already registered.'),
            ...adminOnly,
          },
        },
      },
    },
    components: {
      schemas: { ErrorResponse: errorResponseSchema },
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
  })
}
