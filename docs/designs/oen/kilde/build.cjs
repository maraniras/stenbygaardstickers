const fs=require('fs'),S=__dirname;
const t=fs.readFileSync(process.argv[3]||S+'/template.html','utf8');
const out=t.replace('__SHAPES__',fs.readFileSync(S+'/shapes.json','utf8')).replace('__MOUTH__',fs.existsSync(S+'/mouth.json')?fs.readFileSync(S+'/mouth.json','utf8'):'[]').replace('__PHOTO__',fs.readFileSync(S+'/photo.b64','utf8'));
fs.writeFileSync(process.argv[2],out);console.log(out.length);
