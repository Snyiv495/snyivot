/*****************
    reaction.js
    スニャイヴ
    2026/12/29
*****************/

module.exports = {
    exe : execute
}

const gui = require("../core/gui");
const utils = require("../core/utils");
const gyotaku = require("../features/gyotaku");

// 引用魚拓送信
async function gyotakuQuote(reaction, user, map){
    try{
        // 情報の取得
        const message = reaction.message;

        // ロード画面
        let roading;
        if(message.author.id === message.client.user.id){
            roading = await message.reply(gui.create(map, "gyotaku_roading"));
        }
        if(message.author.id !== message.client.user.id){
            roading = await utils.sendGUI(message, gui.create(map, "gyotaku_roading"));
        }

        // メッセージの確認
        if(!message.cleanContent){
            await utils.sendGUI(roading, gui.create(map, "gyotaku_error_nocontent",
                {
                    "{{__COMPONENTS__}}" : "hide"
                }
            ));
            return;
        }
        
        try{
            // 引用魚拓作成
            const result = await gyotaku.createQuote(message.cleanContent, reaction.emoji.name, utils.getUserObj(message), utils.getDate(message), map);

            // 引用魚拓送信
            await utils.sendGUI(roading, gui.create(map, "gyotaku_quote",
                {
                    "{{__GYOTAKU_NAME__}}" : result.property.name,
                    "{{__GYOTAKU_BASE64__}}" : result.base64,
                    "{{__CREATOR_NAME__}}" : user.displayName,
                    "{{__CREATOR_ICON__}}" : user.displayAvatarURL()
                }
            ));

        }catch(e){
            await utils.sendGUI(roading, gui.create(map, "gyotaku_error_id",
                {
                    "{{__COMPONENTS__}}" : "hide"
                }
            ));
            return;
        };

        return;

    }catch(e){
        throw new Error(`reaction.js => gyotakuQuote() \n ${e}`);
    }
}

// 削除
async function remove(reaction, user, map){
    try{
        // 情報の取得
        const message = reaction.message;

        // メッセージを削除
        if(message.author.id === message.client.user.id || message.author.id === user.id){
            await message.delete().catch(() => null);
            return;
        }

        return;

    }catch(e){
        throw new Error(`reaction.js => remove() \n ${e}`);
    }
}

// 実行
async function execute(reaction, user, map){
    try{
        const system_id = utils.getSystemId(reaction);

        // 引用魚拓
        if(system_id === "reaction_gyotaku_quote"){
            await gyotakuQuote(reaction, user, map);
            return;
        }

        // 削除
        if(system_id === "reaction_remove"){
            await remove(reaction, user, map);
            return;
        }

    }catch(e){
        throw new Error(`reaction.js => execute() \n ${e}`);
    }

    throw new Error(`reaction.js => execute() \n not define system id`);
}