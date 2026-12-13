/**
 * BullMQ forbids ':' in custom job ids, but protocol's jobs.jobIds use ':' separators.
 * Use this on every id passed to BullMQ. (Reported: protocol jobIds should not contain ':'.)
 */
export const bullJobId = (id: string) => id.replace(/:/g, '_')
