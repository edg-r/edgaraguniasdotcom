// Makes the relief of the matte paper away from the page's own thread.
import { paperRelief } from './paperRelief.js';

onmessage = ({ data }) => {
  const making = paperRelief(data);
  let step = making.next();
  while (!step.done) step = making.next();
  postMessage(step.value, [step.value.buffer]);
};
