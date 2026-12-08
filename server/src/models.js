import mongoose from 'mongoose';
const {Schema,model}=mongoose;
const opts={timestamps:true};
export const Customer=model('Customer',new Schema({code:{type:String,unique:true,required:true},name:{type:String,required:true}},opts));
export const Product=model('Product',new Schema({code:{type:String,unique:true,required:true},name:{type:String,required:true},pricePaise:{type:Number,required:true,min:0},stock:{type:Number,required:true,min:0}},opts));
const line={customer:{type:Schema.Types.ObjectId,ref:'Customer',required:true},product:{type:Schema.Types.ObjectId,ref:'Product',required:true},quantity:{type:Number,required:true,min:1},unitPricePaise:{type:Number,required:true,min:0},discount:{type:Number,required:true,min:0,max:20},totalPaise:{type:Number,required:true,min:0}};
export const Quote=model('Quote',new Schema({code:{type:String,unique:true,required:true},...line,status:{type:String,enum:['Draft','Sent'],default:'Draft'}},opts));
export const Order=model('Order',new Schema({code:{type:String,unique:true,required:true},quote:{type:Schema.Types.ObjectId,ref:'Quote',unique:true,required:true},...line,status:{type:String,default:'Open'}},opts));
