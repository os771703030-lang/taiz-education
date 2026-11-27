'use strict';
const str=()=>({type:'string'});
const enumeration=(...values)=>({type:'string',enum:values});
const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
// Only keywords already supported by the Step 7.2 transport validator.
// Cardinality, nonempty text and cross-field conditions are semantic checks in 7.6.
function createRemedialSchema(){return obj({
  status:enumeration('ok','insufficient_context'),
  analysis:obj({possible_reason:str(),target_concept:str()}),
  learning:obj({explanation:str(),example:str()}),
  remedial_question:obj({question_text:str(),question_type:enumeration('multiple_choice'),
    options:{type:'array',items:obj({id:enumeration('A','B','C','D'),text:str()})},
    correct_answer:enumeration('A','B','C','D',''),hint:str(),explanation:str()})
});}
module.exports={createRemedialSchema};
