import { parentPort, workerData } from 'node:worker_threads';
import { openDatabase } from '../src/db/connection.js';
import { createTransfer } from '../src/services/transfers.js';

//One simulated client for the concurrency tests. It opens its OWN connection to the database
// file, says it is ready, waits for the start signal and then runs its transfers
// All clients are released together, so their transfers really overlap (FR-3, ADR-0002)  

const { dbPath, signal, jobs } = workerData;
const db = openDatabase(dbPath);
const flag = new Int32Array(signal);

parentPort.postMessage('ready');
Atomics.wait(flag, 0, 0);

const results = [];
for (const job of jobs) {
    try {
        const { status, body } = createTransfer(db, job);
        results.push({ ok: true, status, id: body.id });
    } catch (err) {
        results.push({ok: false, status: err.status ?? 500, code: err.code ?? err.message });
    }
}
db.close();
parentPort.postMessage(results);