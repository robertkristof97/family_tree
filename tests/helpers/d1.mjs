import {DatabaseSync} from 'node:sqlite';
export function localD1(schema){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(schema);
 let count=0,failSql=null;
 const statement=(sql,args=[])=>({sql,args,bind(...values){return statement(sql,values);},async first(){count++;return sqlite.prepare(sql).get(...args)||null;},async all(){count++;return {results:sqlite.prepare(sql).all(...args)};},async run(){count++;const result=sqlite.prepare(sql).run(...args);return {success:true,meta:{changes:Number(result.changes)}};}});
 const db={prepare:sql=>statement(sql),async batch(statements){sqlite.exec('BEGIN');try{const out=[];for(const s of statements){count++;if(failSql&&s.sql.includes(failSql))throw Error('Injected failure');const stmt=sqlite.prepare(s.sql),columns=stmt.columns();if(columns.length)out.push({success:true,results:stmt.all(...s.args),meta:{changes:0}});else{const result=stmt.run(...s.args);out.push({success:true,results:[],meta:{changes:Number(result.changes)}});}}sqlite.exec('COMMIT');return out;}catch(error){sqlite.exec('ROLLBACK');throw error;}},resetCount(){count=0;},getCount(){return count;},failOn(value){failSql=value;},raw:sqlite};
 return db;
}
