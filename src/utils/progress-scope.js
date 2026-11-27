'use strict';
const {createHmac}=require('node:crypto');
// A non-authorizing local partition identifier, not a token or proof of identity.
function progressScope(user,account,env=process.env){
    if(user.role!=='student')return null;
    const key=createHmac('sha256',Buffer.from(env.JWT_SECRET,'hex')).update('taiz:local-progress-scope:v1').digest();
    return createHmac('sha256',key).update(JSON.stringify([
        env.DB_HOST,env.DB_PORT,env.DB_NAME,user.school_id,user.user_id,user.class_id,
        user.grade_name,user.section_name,user.username,account.roster_id??null,account.account_created_at??null
    ])).digest('hex');
}
module.exports={progressScope};
