/*****************
    ai.js
    スニャイヴ
    2026/12/29
*****************/

module.exports = {
    createChat : createChat,
    createAssist : createAssist,
}

// プロパティの取得
// const ai_chat_property = map.get("ai_property_json").find(element => element.id === "ai_chat" && element.support === "prompt");
// if(!ai_chat_property) throw new Error(`ai.js => createChat() \n not define property id : ai_chat`);

const utils = require('../core/utils');
const gemini = require('../integrations/gemini');

// 呼び出せる関数の取得
function getPropertyFunctions(map){
    try{
        const functions = map.get("ai_property_json").filter(element => element.support === "function").map(element => (
            {
                name : element.name,
                description : element.description,
                parameters : element.parameters
            }
        ));

        return functions;

    }catch(e){
        throw new Error(`ai.js => getPropertyFunctions() \n ${e}`);
    }
}

// チャットAIで作成
async function createChat(user_name, chat, chat_log, date, time, map){
    try{
        // プロパティの取得
        const ai_chat_property = map.get("ai_property_json").find(element => element.id === "ai_chat" && element.support === "prompt");
        if(!ai_chat_property) throw new Error(`ai.js => createChat() \n not define property id : ai_chat`);

        const replacement = {
            "{{__TIME__}}" : `${date.year}/${date.month}/${date.date}(${date.day}) ${time.hours}:${time.minutes}:${time.seconds}.${time.milliseconds}`,
            "{{__USER_NAME__}}" : user_name,
            "{{__CHAT_LOG__}}" : chat_log,
            "{{__README__}}" : map.get("readme_md")
        };

        const role = ai_chat_property.role.join("\n");
        const style = ai_chat_property.style.join("\n");
        const infomation = utils.replace(ai_chat_property.infomation.join("\n"), replacement);

        // チャット作成
        const response = await gemini.exeChat(chat, `${role}\n${style}\n${infomation}`);

        return response;

    }catch(e){
        throw new Error(`ai.js => createChat() \n ${e}`);
    }
}

// アシストAIで作成
async function createAssist(user_name, chat, chat_log, reference, date, time, map){
    try{
        // プロパティの取得
        const ai_chat_property = map.get("ai_property_json").find(element => element.id === "ai_assist" && element.support === "prompt");
        if(!ai_chat_property) throw new Error(`ai.js => createAssist() \n not define property id : ai_assist`);

        const replacement = {
            "{{__TIME__}}" : `${date.year}/${date.month}/${date.date}(${date.day}) ${time.hours}:${time.minutes}:${time.seconds}.${time.milliseconds}`,
            "{{__USER_NAME__}}" : user_name,
            "{{__CHAT_LOG__}}" : chat_log,
            "{{__REFERENCE__}}" : reference,
            "{{__README__}}" : map.get("readme_md")
        };

        const role = ai_chat_property.role.join("\n");
        const style = ai_chat_property.style.join("\n");
        const infomation = utils.replace(ai_chat_property.infomation.join("\n"), replacement);
        const functions = getPropertyFunctions(map);

        // チャット作成
        const response = await gemini.exeFunc(chat, `${role}\n${style}\n${infomation}`, functions);

        return response;

    }catch(e){
        throw new Error(`ai.js => createAssist() \n ${e}`);
    }
}