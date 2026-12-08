import {test} from 'node:test';import assert from 'node:assert/strict';import {quoteTotal} from '../src/domain.js';
test('100 chairs at Rs 2000',()=>assert.equal(quoteTotal(200000,100,0),20000000));
test('10% discount',()=>assert.equal(quoteTotal(200000,50,10),9000000));
test('round to integer paise',()=>assert.equal(quoteTotal(101,1,10),91));
test('invalid values rejected',()=>{for(const q of [0,-1,1.5,NaN,100001])assert.throws(()=>quoteTotal(100,q,0));assert.throws(()=>quoteTotal(100,1,21));assert.throws(()=>quoteTotal(-100,1,0));});
