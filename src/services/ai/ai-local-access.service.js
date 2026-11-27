'use strict';
// General live mode is strictly an adult-operated, synthetic-data local sandbox.
// An operator attestation is not an age check or a PII detector.
const TEST_DB='taiz_education_ai_test';
function localTestingEnabled(env=process.env){
 return env.AI_ACCESS_MODE==='local_testing' && env.AI_TEST_DATA_ONLY==='true' &&
 env.NODE_ENV==='development' && env.DB_NAME===TEST_DB &&
 ['127.0.0.1','localhost','::1'].includes(env.DB_HOST);
}
module.exports={TEST_DB,localTestingEnabled};
