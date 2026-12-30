/*****************
    ai.js
    スニャイヴ
    2026/12/29
*****************/

module.exports = {
    exe : execute
}

const cui = require('../core/cui');
const gui = require('../core/gui');
const utils = require('../core/utils');
const ai = require('../features/ai');

// チャットAI
async function chat(interaction, map){
    try{
        const user_name = utils.getUserName(interaction);
        const chat = utils.getArgValue(interaction, "prompt");
        const date = utils.getDate(interaction);
        const time = utils.getTime(interaction);
        const channel_messages = [...(await interaction.channel.messages.fetch({limit: 20})).values()].sort((a, b) => a.createdTimestamp - b.createdTimestamp);
        const chat_log = JSON.stringify(channel_messages.map(message => (
            {
                username : message.author.displayName,
                content : message.content,
                timestamp : message.createdAt.toISOString()
            }
        )));

        const gemini_response = (await ai.createChat(user_name, chat, chat_log, date, time, map))?.text ?? "...🐱?";

        await utils.sendGUI(interaction, gui.create(map, "ai_chat",
            {
                "{{__CHAT__}}" : chat,
                "{{__CHAT_RESPONSE__}}" : gemini_response.replaceAll("な", "にゃ").replaceAll("ナ, ニャ")
            }
        ));

        return;

    }catch(e){
        throw new Error(`ai.js => chat() \n ${e}`);
    }
}

// アシストAI
async function assist(message, map){
    try{
        const user_name = utils.getUserName(message);
        const date = utils.getDate(message);
        const time = utils.getTime(message);
        const reference = message.reference ? (await message.fetchReference().catch(() => null))?.cleanContent : "null";
        const channel_messages = [...(await message.channel.messages.fetch({limit: 21})).values()].sort((a, b) => a.createdTimestamp - b.createdTimestamp);
        const chat_log = JSON.stringify(channel_messages.filter(m => m.id !== message.id).map(message => (
            {
                username : message.author.displayName,
                content : message.content,
                timestamp : message.createdAt.toISOString()
            }
        )));

        const gemini_response = (await ai.createAssist(user_name, message.cleanContent, chat_log, reference, date, time, map));
        const function_call = gemini_response?.functionCalls?.[0];

        if(function_call?.name === "reply" && function_call?.args) function_call.args.reply.replaceAll("な", "にゃ").replaceAll("ナ, ニャ");
        
        message.system_id = function_call?.name ?? "reply";
        message.args = function_call?.args ?? {"reply" : "...🐱?"};

        await cui.message(message, map);

        return;

    }catch(e){
        throw new Error(`ai.js => assist() \n ${e}`);
    }
}

// AIコマンド実行
async function execute(trigger, map){
    try{
        const system_id = utils.getSystemId(trigger);

        // モーダルの送信
        if(system_id.startsWith("ai_modal")){
            await utils.sendModal(trigger, gui.create(map, system_id));
            await utils.sendGUI(trigger, gui.create(map, "ai"));
            return;
        }

        // 延期の送信
        if(utils.isInteraction(trigger)){
            await utils.sendDefer(trigger);
        }

        // チャットAIコマンド
        if(system_id === "ai_chat"){
            await chat(trigger, map);
            return;
        }
        
        // アシストAIコマンド
        if(system_id === "ai_assist"){
            await assist(trigger, map);
            return;
        }

        // GUI送信
        await utils.sendGUI(trigger, gui.create(map, system_id));

        return;

    }catch(e){
        throw new Error(`ai.js => execute() \n ${e}`);
    }
}