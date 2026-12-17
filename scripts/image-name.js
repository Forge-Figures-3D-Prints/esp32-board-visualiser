import { createHash } from 'node:crypto';

// An image is named after what went into it, so a changed sketch gets a new
// file and the tests can tell when an image is out of date.
export const imageName = (fqbn, sketch) => createHash('sha256').update(`${fqbn}\n${sketch}`).digest('hex').slice(0, 16);
