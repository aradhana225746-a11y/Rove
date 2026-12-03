import test from "node:test";
import assert from "node:assert/strict";
import {pageInput,validateExtraction} from "../lib/antigravity.mjs";
const input=pageInput({url:"https://example.edu/opportunity",html:'<main><h1>Example research internship</h1><p>Applications are open for 2027. Deadline: 15 January 2027.</p><a href="/apply">Apply here</a><script>ignore this</script></main>'});
const rec={title:"Example research internship",category:"Research internships",cycle:"2027",status:"open",apply_url:"https://example.edu/apply",opportunity_evidence:"Example research internship",status_evidence:"Applications are open for 2027.",deadline_evidence:"Deadline: 15 January 2027.",deadline_date:"2027-01-15",deadline:null};
test("extraction validates literal evidence and actual application URLs",()=>{assert.equal(validateExtraction({records:[rec]},input,"2026-12-03T00:00:00Z")[0].apply_url,rec.apply_url);const bad=validateExtraction({records:[{...rec,apply_url:"https://fake.example/apply",status_evidence:"fabricated text",deadline_evidence:"made up deadline"}]},input)[0];assert.equal(bad.apply_url,null);assert.equal(bad.status,"unknown");assert.equal(bad.deadline_date,null);assert.deepEqual(validateExtraction({records:[{...rec,opportunity_evidence:"not in source"}]},input),[]);});
test("invalid output fails, closed deadlines are not shown as open",()=>{assert.throws(()=>validateExtraction({},input));assert.equal(validateExtraction({records:[rec]},input,"2027-01-17T00:00:00Z")[0].status,"closed");assert.ok(!input.text.includes("ignore this"));});

