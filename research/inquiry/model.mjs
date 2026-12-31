// Model boundary for finite closed-world deterministic inquiry.
export const INQUIRY_SCHEMA = 'epg-inquiry/1'
export const INQUIRY_INPUT_MAX_BYTES = 96 * 1024
const idPattern = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/
const check = (condition, code) => {
  if (!condition) throw new Error(code)
}
const isID = value => typeof value === 'string' && idPattern.test(value)
const scalar = value =>
  typeof value === 'boolean' ||
  (typeof value === 'string' && value.length <= 512) ||
  Number.isSafeInteger(value)
// Preserve scalar type and normalize the one IEEE-754 representation that
// would otherwise serialize differently from ordinary equality.
const canonicalScalar = value => Object.is(value, -0) ? 0 : value
const compareID = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0

function record(value, required = [], optional = []) {
  check(value !== null && typeof value === 'object' &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)), 'INVALID_OBJECT')
  const keys = Reflect.ownKeys(value)
  check(keys.every(key => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    return typeof key === 'string' && descriptor.enumerable &&
      Object.hasOwn(descriptor, 'value')
  }), 'INVALID_OBJECT')
  if (required.length || optional.length) {
    check(required.every(key => Object.hasOwn(value, key)) &&
      keys.every(key => required.includes(key) || optional.includes(key)), 'INVALID_FIELDS')
  }
  return keys
}

function list(value, limit) {
  check(Array.isArray(value) && value.length <= limit, 'INVALID_LIST')
  // A sparse or decorated JS array is not a JSON array.
  check(Object.keys(value).length === value.length &&
    Reflect.ownKeys(value).length === value.length + 1, 'INVALID_LIST')
  for (let i = 0; i < value.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(i))
    check(descriptor?.enumerable && Object.hasOwn(descriptor, 'value'), 'INVALID_LIST')
  }
}

function uniqueIDs(items) {
  check(new Set(items.map(item => item.id)).size === items.length, 'DUPLICATE_ID')
}

// Throws a stable input-error code for an ambiguous or incomplete model.
// An observation inconsistent with the total model is valid but has no fiber.
export function prepareInquiry(input) {
  record(input, ['schema','histories','questions'], ['observed'])
  check(input.schema === INQUIRY_SCHEMA, 'SCHEMA_VERSION')
  list(input.histories, 60)
  list(input.questions, 20)
  const questions = input.questions.map(q => {
    record(q, ['id','label','cost'])
    check(isID(q.id), 'INVALID_ID')
    check(typeof q.label === 'string' && q.label.length <= 512, 'INVALID_LABEL')
    check(Number.isSafeInteger(q.cost) && q.cost > 0 && q.cost <= 1000000, 'INVALID_COST')
    return {id:q.id, label:q.label, cost:q.cost}
  }).sort(compareID)
  uniqueIDs(questions)
  const questionIDs = new Set(questions.map(q => q.id))
  const histories = input.histories.map(history => {
    record(history, ['id','target','answers'])
    check(isID(history.id), 'INVALID_ID')
    check(scalar(history.target), 'INVALID_TARGET')
    const answerKeys = record(history.answers)
    check(answerKeys.length === questions.length &&
      answerKeys.every(key => questionIDs.has(key)), 'INCOMPLETE_ANSWERS')
    check(questions.every(q => Object.hasOwn(history.answers,q.id) &&
      scalar(history.answers[q.id])), 'INVALID_ANSWER')
    return {
      id:history.id,
      target:canonicalScalar(history.target),
      answers:Object.fromEntries(questions.map(q => [q.id, canonicalScalar(history.answers[q.id])])),
    }
  }).sort(compareID)
  uniqueIDs(histories)
  const observationInput = Object.hasOwn(input, 'observed') ? input.observed : {}
  const observationKeys = record(observationInput).sort()
  check(observationKeys.every(key => questionIDs.has(key)), 'UNKNOWN_OBSERVED_QUESTION')
  check(observationKeys.every(key => scalar(observationInput[key])), 'INVALID_OBSERVATION')
  const observed = Object.fromEntries(observationKeys.map(key => [key, canonicalScalar(observationInput[key])]))
  const normalized = {schema:INQUIRY_SCHEMA,histories,questions,observed}
  check(new TextEncoder().encode(JSON.stringify(normalized)).length <= INQUIRY_INPUT_MAX_BYTES,
    'INPUT_SIZE')
  const remaining = histories.filter(history => observationKeys.every(key => history.answers[key] === observed[key]))
  const available = questions.filter(question => !Object.hasOwn(observed, question.id))
  const targets = [...new Set(remaining.map(history => history.target))]
  return {...normalized,remaining,available,targets}
}

// The caller supplies the normalized remaining fiber and available catalog.
// Equal answers under every available observation certify impossibility of
// identifying both target values in this finite closed model.
export function indistinguishablePair(remaining, available) {
  for (let i = 0; i < remaining.length; i++) {
    for (let j = i + 1; j < remaining.length; j++) {
      const a = remaining[i], b = remaining[j]
      if (a.target !== b.target &&
          available.every(q => a.answers[q.id] === b.answers[q.id])) {
        return [a.id, b.id]
      }
    }
  }
  return null
}
