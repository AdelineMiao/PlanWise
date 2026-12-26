const {test}=require('node:test');
const assert=require('node:assert/strict');
const {resolveCategory,categorizeItems,normalizeLabel,validLabel,loadUserCategories}=require('../categories');
const library=[
 {category_id:'a',name:'Homework'},
 {category_id:'b',name:'Deadlines'},
 {category_id:'c',name:'Yale Research'},
 {category_id:'d',name:'健身'},
];
test('AI exact and normalized existing categories reuse the existing verified ID',()=>{
 assert.deepEqual(resolveCategory({category_name:'  HOMEWORK  ',title:'Read chapter'},library),{categoryId:'a',categoryName:'Homework'});
 assert.deepEqual(resolveCategory({category_name:'Deadline',title:'Submit paper'},library),{categoryId:'b',categoryName:'Deadlines'});
 assert.deepEqual(resolveCategory({category_name:'Yale Research',categoryId:'other-account',title:'Data analysis'},library),{categoryId:'c',categoryName:'Yale Research'});
});
test('AI reusable missing categories are offered by name, without trusting proposed ID',()=>{
 assert.deepEqual(resolveCategory({category_name:'Travel',categoryId:'unverified',title:'Flight'},library),{categoryId:null,categoryName:'Travel'});
 assert.deepEqual(resolveCategory({category_name:'Studio practice',title:'Practice illustration'},library),{categoryId:null,categoryName:'Studio practice'});
});
test('Fallback recognizes English and Chinese task types and custom labels',()=>{
 assert.deepEqual(resolveCategory({title:'Finish statistics homework'},library),{categoryId:'a',categoryName:'Homework'});
 assert.deepEqual(resolveCategory({title:'明天健身一小时'},library),{categoryId:'d',categoryName:'健身'});
 assert.deepEqual(resolveCategory({title:'Yale Research literature review'},library),{categoryId:'c',categoryName:'Yale Research'});
 assert.deepEqual(resolveCategory({title:'交作业',notes:'周五截止'},library),{categoryId:'a',categoryName:'Homework'});
 assert.deepEqual(resolveCategory({title:'Submit applications'},library),{categoryId:'b',categoryName:'Deadlines'});
});
test('Uncertain/invalid model categories leave the event Uncategorized unless fallback has evidence',()=>{
 assert.deepEqual(resolveCategory({category_name:'uncategorized',title:'Something'},[]),{categoryId:null,categoryName:''});
 assert.deepEqual(resolveCategory({category_name:'<script>alert(1)</script>',title:'Something'},[]),{categoryId:null,categoryName:''});
 assert.equal(validLabel('x'.repeat(41)),false);
 assert.equal(normalizeLabel('  School   Work '),'School Work');
});
test('Categories do not change timing, kind or priority of scheduled items',()=>{
 const item={title:'Essay',category_name:'Homework',date:'2026-12-27',start_time:'09:00',duration_min:60,kind:'task',priority:'high',deadline:'2026-12-28T09:00:00'};
 const [output]=categorizeItems([item],library);
 assert.deepEqual(output,{...item,categoryId:'a',categoryName:'Homework'});
});
test('Category lookup is scoped to verified account UID',async()=>{
 let scoped;
 const admin={from:table=>{assert.equal(table,'planwise_categories');return {
   select:cols=>{assert.equal(cols,'category_id,name');return {eq:(field,value)=>{scoped={field,value};return {order:()=>({limit:async()=>({data:library,error:null})})};}}}
 }}};
 assert.deepEqual(await loadUserCategories(admin,'verified-user'),library);
 assert.deepEqual(scoped,{field:'user_id',value:'verified-user'});
});
