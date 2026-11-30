import {readFile,writeFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile('../e-commerce-store-app/lib/catalog.ts','utf8');
const escape=value=>String(value).replaceAll("'","''");
let sql='-- Sample catalog. Replace stock and service-zone boundaries before launch.\n';
for(const [key,prefix,department] of [['meals','m','restaurant'],['groceries','g','supermarket']]){
 const text=source.match(new RegExp(`const ${key} = (\\[[\\s\\S]*?\\]) as const;`))?.[1];
 if(!text)throw new Error('Catalog source missing');
 const entries=vm.runInNewContext(text);
 for(const category of new Set(entries.map(row=>row[1])))sql+=`insert into categories(name,department) values('${escape(category)}','${department}');\n`;
 entries.forEach(([name,category,size,price],index)=>{
  const id=prefix+index;
  sql+=`insert into products(id,category_id,department,name,description,price_kobo,stock,active) values('${id}',(select id from categories where name='${escape(category)}' and department='${department}'),'${department}','${escape(name)}','${escape(size)}',${price*100},100,${!((prefix==='m'&&index===9)||(prefix==='g'&&index===13))});\n`;
  if(prefix==='m')sql+=`insert into modifiers(product_id,name,price_kobo) values('${id}','Extra plantain',50000);\n`;
 });
}
sql+="insert into zones(name,lat,lng,radius_m,fee_kobo) values('Lekki Phase 1',6.4474,3.4723,2500,120000),('Victoria Island',6.4281,3.4219,3000,120000);\n";
await writeFile('supabase/seed.sql',sql);
