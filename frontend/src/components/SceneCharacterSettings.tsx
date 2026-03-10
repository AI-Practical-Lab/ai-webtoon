import React, { useState } from 'react';
import { PlusOutlined, CloseOutlined, EditOutlined, CheckOutlined } from '@ant-design/icons';

interface CharacterSetting {
  name: string;
  gender?: string;
  emotion?: string;
  action?: string;
}

interface SceneCharacterSettingsProps {
  characters: CharacterSetting[];
  onUpdate: (characters: CharacterSetting[]) => void;
}

export const SceneCharacterSettings: React.FC<SceneCharacterSettingsProps> = ({ characters, onUpdate }) => {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [tempName, setTempName] = useState('');
  const [tempGender, setTempGender] = useState('男');
  const [tempEmotion, setTempEmotion] = useState('');
  const [tempAction, setTempAction] = useState('');

  const handleAdd = () => {
    // If there is already an empty character being edited, don't add another
    if (editingIndex !== null) return;
    
    const newChars = [...characters, { 
      name: '新角色', 
      gender: '男',
      emotion: '',
      action: ''
    }];
    onUpdate(newChars);
    setEditingIndex(newChars.length - 1);
    setTempName('新角色');
    setTempGender('男');
    setTempEmotion('');
    setTempAction('');
  };

  const handleRemove = (index: number) => {
    const newChars = [...characters];
    newChars.splice(index, 1);
    onUpdate(newChars);
    if (editingIndex === index) {
      setEditingIndex(null);
    } else if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex - 1);
    }
  };

  const startEdit = (index: number) => {
    const char = characters[index];
    setEditingIndex(index);
    setTempName(char.name);
    setTempGender(char.gender || '男');
    setTempEmotion(char.emotion || '');
    setTempAction(char.action || '');
  };

  const saveEdit = () => {
    if (editingIndex === null) return;
    
    const newChars = [...characters];
    newChars[editingIndex] = {
      name: tempName,
      gender: tempGender,
      emotion: tempEmotion,
      action: tempAction
    };
    onUpdate(newChars);
    setEditingIndex(null);
  };

  const cancelEdit = () => {
    if (editingIndex !== null) {
      setEditingIndex(null);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-slate-400 uppercase tracking-wider">
          人物设定 <span className="text-xs text-slate-600 ml-1">({characters.length})</span>
        </label>
        <button
          onClick={handleAdd}
          className="text-xs flex items-center gap-1 text-blue-400 hover:text-blue-300 transition-colors"
        >
          <PlusOutlined style={{ fontSize: '12px' }} />
          <span>添加</span>
        </button>
      </div>
      


      <div className="space-y-2">
        {characters.map((char, index) => (
          <div key={index} className="bg-slate-800/30 border border-slate-700/50 rounded-lg p-3 group hover:border-slate-600/50 transition-colors">
            {editingIndex === index ? (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tempName}
                    onChange={(e) => setTempName(e.target.value)}
                    className="flex-1 bg-slate-900/50 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 focus:border-blue-500/50 outline-none"
                    placeholder="角色名称"
                    autoFocus
                  />
                  <select
                    value={tempGender}
                    onChange={(e) => setTempGender(e.target.value)}
                    className="w-16 bg-slate-900/50 border border-slate-700 rounded px-1 py-1 text-xs text-slate-200 focus:border-blue-500/50 outline-none"
                  >
                    <option value="男">男</option>
                    <option value="女">女</option>
                    <option value="其他">其他</option>
                  </select>
                </div>
                <textarea
                  value={tempEmotion}
                  onChange={(e) => setTempEmotion(e.target.value)}
                  className="w-full bg-slate-900/50 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 focus:border-blue-500/50 outline-none resize-none"
                  placeholder="人物情绪..."
                  rows={2}
                />
                <textarea
                  value={tempAction}
                  onChange={(e) => setTempAction(e.target.value)}
                  className="w-full bg-slate-900/50 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 focus:border-blue-500/50 outline-none resize-none"
                  placeholder="人物动作..."
                  rows={2}
                />
                <div className="flex justify-end gap-2">
                  <button onClick={cancelEdit} className="text-xs text-slate-400 hover:text-slate-300">取消</button>
                  <button onClick={saveEdit} className="text-xs flex items-center gap-1 text-green-400 hover:text-green-300">
                    <CheckOutlined style={{ fontSize: '12px' }} />
                    <span>确认</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-medium text-blue-200 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">
                        {char.name}
                      </span>
                      <span className="text-[10px] text-slate-400 bg-slate-700/30 px-1.5 py-0.5 rounded">
                        {char.gender || '男'}
                      </span>
                    </div>
                    {char.emotion && (
                      <p className="text-xs text-slate-400 leading-relaxed line-clamp-1">
                        <span className="text-slate-500">情绪:</span> {char.emotion}
                      </p>
                    )}
                    {char.action && (
                      <p className="text-xs text-slate-400 leading-relaxed line-clamp-1">
                        <span className="text-slate-500">动作:</span> {char.action}
                      </p>
                    )}
                    {!char.emotion && !char.action && (
                      <p className="text-xs text-slate-400 leading-relaxed line-clamp-1">
                        暂无情绪和动作描述
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity absolute top-0 right-0 bg-slate-800/80 rounded backdrop-blur-sm">
                    <button
                      onClick={() => startEdit(index)}
                      className="p-1.5 text-slate-400 hover:text-blue-400 transition-colors"
                      title="编辑"
                    >
                      <EditOutlined style={{ fontSize: '12px' }} />
                    </button>
                    <button
                      onClick={() => handleRemove(index)}
                      className="p-1.5 text-slate-400 hover:text-red-400 transition-colors"
                      title="删除"
                    >
                      <CloseOutlined style={{ fontSize: '12px' }} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
        
        {characters.length === 0 && (
          <div className="text-xs text-slate-500 text-center py-4 border border-dashed border-slate-700/50 rounded-lg hover:border-slate-600/50 transition-colors cursor-pointer" onClick={handleAdd}>
            点击添加人物关联
          </div>
        )}
      </div>
    </div>
  );
};
