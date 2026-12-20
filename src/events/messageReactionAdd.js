/****************************
    messageReactionAdd.js
    スニャイヴ
    2026/12/20
****************************/

module.exports = {
    exe : execute
};

const gui = require('../core/gui');

// クールダウンの確認
function onCooldown(user, map){
    const cooldown_user_ms = 5 * 1000;
    const cooldowns = [
        {key : `reaction_cooldown_user_${user.id}`, ms : cooldown_user_ms}
    ];

    // クールダウンの確認
    if(cooldowns.some(cooldown => map.has(cooldown.key))) return true;

    // クールダウンの追加
    for(const cooldown of cooldowns){
        map.set(cooldown.key, true);
        setTimeout(() => map.delete(cooldown.key), cooldown.ms).unref();
    }

    return false;
}

async function execute(reaction, user, details, map){
    try{
        // データの補完
        if(reaction.partial) await reaction.fetch();
        if(user.partial) await user.fetch();

        // リアクション確認
        if(user.bot) return;

        for(const element of map.get("reaction_property_json")){
            if(element.emoji === reaction.emoji.name){
                // クールダウンの確認
                if(element.spam && onCooldown(user, map)) return;

                reaction.system_id = element.system_id;
                await gui.reaction(reaction, user, map);
                
                return;
            }
        }
    }catch(e){
        console.error("messageReactionAdd.js => execute() \n", e);
    }
}