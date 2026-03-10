import React, { useState, useEffect, useMemo } from 'react';
import { Button, Input, Form, message, Tooltip, Empty, Popconfirm } from 'antd';
import { PlusOutlined, DeleteOutlined, EditOutlined, SearchOutlined, UserOutlined } from '@ant-design/icons';
import { 
  getCharacters, 
  createCharacter, 
  updateCharacter, 
  deleteCharacter, 
  Character 
} from '../services/characterService';
import { List as VirtualList } from 'react-window';
import { AutoSizer } from 'react-virtualized-auto-sizer';

interface CharacterManagerProps {
  projectId: string;
  embedded?: boolean;
}

const CharacterManager: React.FC<CharacterManagerProps> = ({ projectId, embedded = false }) => {
  const [characters, setCharacters] = useState<Character[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState<Character | null>(null);
  const [searchText, setSearchText] = useState('');
  const [form] = Form.useForm();

  useEffect(() => {
    if (projectId) {
      loadCharacters();
    }
  }, [projectId]);

  const loadCharacters = async () => {
    try {
      setLoading(true);
      const data = await getCharacters(projectId);
      setCharacters(data);
    } catch (error) {
      console.error('Failed to load characters', error);
      message.error('加载人物列表失败');
    } finally {
      setLoading(false);
    }
  };

  const filteredCharacters = useMemo(() => {
    if (!searchText) return characters;
    return characters.filter(c => 
      c.name.toLowerCase().includes(searchText.toLowerCase()) || 
      (c.description && c.description.toLowerCase().includes(searchText.toLowerCase()))
    );
  }, [characters, searchText]);

  const handleAdd = () => {
    setEditingCharacter(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (character: Character) => {
    setEditingCharacter(character);
    form.setFieldsValue({
      name: character.name,
      description: character.description,
      face_features: character.face_features,
      clothing_features: character.clothing_features,
      hair_features: character.hair_features
    });
    setModalVisible(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteCharacter(id);
      message.success('删除成功');
      loadCharacters();
    } catch (error) {
      console.error('Failed to delete character', error);
      message.error('删除失败');
    }
  };

  const handleModalOk = async () => {
    try {
      const values = await form.validateFields();
      if (editingCharacter) {
        await updateCharacter(editingCharacter.id, values);
        message.success('更新成功');
      } else {
        await createCharacter(projectId, values);
        message.success('创建成功');
      }
      setModalVisible(false);
      loadCharacters();
    } catch (error) {
      console.error('Failed to save character', error);
    }
  };

  const CharacterCard = ({ item }: { item: Character }) => (
    <div className="bg-slate-800 rounded-lg p-3 border border-slate-700 hover:border-blue-500 transition-all group flex flex-col justify-between h-[100px] relative">
      <div className="flex justify-between items-start mb-1">
        <div className="flex items-center gap-2">
          <UserOutlined className="text-blue-400" />
          <span className="font-bold text-slate-200 truncate max-w-[120px]" title={item.name}>{item.name}</span>
        </div>
        
        {/* Hover Actions */}
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity absolute top-2 right-2 bg-slate-800 pl-2">
          <Tooltip title="编辑">
            <Button 
              type="text" 
              icon={<EditOutlined />} 
              size="small" 
              className="text-slate-400 hover:text-blue-400"
              onClick={() => handleEdit(item)}
              aria-label="edit"
            />
          </Tooltip>
          <Popconfirm
            title="确认删除该人物？"
            description="删除后无法恢复"
            onConfirm={() => handleDelete(item.id)}
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
          >
            <Button 
              type="text" 
              icon={<DeleteOutlined />} 
              size="small" 
              className="text-slate-400 hover:text-red-400"
              aria-label="delete"
            />
          </Popconfirm>
        </div>
      </div>
      <p className="text-sm text-slate-400 m-0 line-clamp-2 leading-relaxed" title={item.description}>
        {item.description}
      </p>
    </div>
  );

  const Row = ({ index, style, data }: { index: number; style: React.CSSProperties; data: Character[] }) => {
    const item = data[index];
    if (!item) return null;
    
    return (
      <div style={style} className="pr-2 pb-2">
         <CharacterCard item={item} />
      </div>
    );
  };

  return (
    <div className={`flex flex-col ${embedded ? 'w-full' : 'h-full bg-slate-900/50 rounded-lg p-4'} text-white`}>
      {/* Header */}
      <div className="flex justify-between items-center mb-4">
        {embedded ? (
          <div className="flex items-center justify-between w-full">
            <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider m-0">人物设定</h3>
            <Button 
              type="primary" 
              size="small"
              icon={<PlusOutlined />} 
              onClick={handleAdd}
              className="bg-blue-600 hover:bg-blue-500 border-none text-xs px-3"
            >
              添加人物
            </Button>
          </div>
        ) : (
          <>
            <h3 className="text-lg font-bold text-white m-0">人物管理 ({characters.length})</h3>
            <Tooltip title="添加新人物">
              <Button 
                type="primary" 
                shape="circle" 
                icon={<PlusOutlined />} 
                onClick={handleAdd}
                size="small"
              />
            </Tooltip>
          </>
        )}
      </div>

      {!embedded && (
        <Input
          placeholder="搜索人物..."
          prefix={<SearchOutlined className="text-gray-400" />}
          value={searchText}
          onChange={e => setSearchText(e.target.value)}
          className="mb-4 bg-slate-800 border-slate-700 text-white placeholder-gray-500 input-field rounded-xl"
          allowClear
        />
      )}

      {/* Content Area */}
      <div className={embedded ? "space-y-3" : "flex-1 overflow-hidden"}>
        {loading ? (
           <div className="text-center text-gray-400 py-4">加载中...</div>
        ) : filteredCharacters.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={<span className="text-gray-400">暂无人物数据</span>} />
        ) : embedded ? (
          // Embedded Mode: Simple List
          <div className="space-y-3">
             {filteredCharacters.map(char => (
               <CharacterCard key={char.id} item={char} />
             ))}
          </div>
        ) : (
          // Standalone Mode: Virtual List
          <AutoSizer
            renderProp={({ height, width }: { height: number | undefined; width: number | undefined }) => (
              <VirtualList
                style={{ height: height || 0, width: width || 0 }}
                rowCount={filteredCharacters.length}
                rowHeight={110}
                rowProps={{ data: filteredCharacters } as any}
                rowComponent={Row}
              />
            )}
          />
        )}
      </div>

      {modalVisible && (
        <div className="modal-overlay" onClick={() => setModalVisible(false)}>
          <div className="modal-content w-full max-w-md rounded-2xl p-6" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-white m-0">
                {editingCharacter ? "编辑人物" : "添加人物"}
              </h3>
              <button 
                onClick={() => setModalVisible(false)}
                className="text-slate-400 hover:text-white transition-colors p-1 hover:bg-white/10 rounded-full"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path>
                </svg>
              </button>
            </div>

            <Form
              form={form}
              layout="vertical"
              name="characterForm"
              className="space-y-4"
            >
              <Form.Item
                name="name"
                label={<span className="text-slate-400">人物名称</span>}
                rules={[
                  { required: true, message: '请输入人物名称' },
                  { max: 15, message: '名称最多15个字符' }
                ]}
              >
                <Input 
                  placeholder="例如：小明" 
                  className="input-glass rounded-xl text-white border-slate-700/50 hover:border-blue-500/50 focus:border-blue-500" 
                  maxLength={15} 
                  showCount 
                />
              </Form.Item>
              <Form.Item
                name="description"
                label={<span className="text-slate-400">综合描述</span>}
                rules={[
                  { required: true, message: '请输入综合描述' },
                  { max: 50, message: '描述最多50个字符' }
                ]}
              >
                <Input.TextArea 
                  placeholder="简短的综合描述..." 
                  rows={2} 
                  maxLength={50} 
                  showCount 
                  className="input-glass rounded-xl text-white border-slate-700/50 hover:border-blue-500/50 focus:border-blue-500"
                />
              </Form.Item>

              <Form.Item
                name="face_features"
                label={<span className="text-slate-400">五官特征</span>}
                rules={[{ max: 500, message: '最多500个字符' }]}
              >
                <Input.TextArea 
                  rows={2} 
                  className="input-glass rounded-xl text-white border-slate-700/50 hover:border-blue-500/50 focus:border-blue-500"
                  placeholder="脸型、眼睛、眉毛、鼻子、嘴唇..." 
                />
              </Form.Item>

              <Form.Item
                name="clothing_features"
                label={<span className="text-slate-400">服饰描述</span>}
                rules={[{ max: 500, message: '最多500个字符' }]}
              >
                <Input.TextArea 
                  rows={2} 
                  className="input-glass rounded-xl text-white border-slate-700/50 hover:border-blue-500/50 focus:border-blue-500"
                  placeholder="款式、颜色、材质、配饰..." 
                />
              </Form.Item>

              <Form.Item
                name="hair_features"
                label={<span className="text-slate-400">发型描述</span>}
                rules={[{ max: 500, message: '最多500个字符' }]}
              >
                <Input.TextArea 
                  rows={2} 
                  className="input-glass rounded-xl text-white border-slate-700/50 hover:border-blue-500/50 focus:border-blue-500"
                  placeholder="长度、颜色、发型、刘海..." 
                />
              </Form.Item>

              <div className="flex justify-end gap-3 mt-8">
                <button 
                  type="button"
                  className="px-4 py-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                  onClick={() => setModalVisible(false)}
                >
                  取消
                </button>
                <button 
                  type="button"
                  className="btn-gradient px-6 py-2 rounded-lg text-white font-medium shadow-lg shadow-blue-500/20"
                  onClick={handleModalOk}
                >
                  保存
                </button>
              </div>
            </Form>
          </div>
        </div>
      )}
      
      {!embedded && (
        <style>{`
          .custom-scrollbar::-webkit-scrollbar {
            width: 6px;
          }
          .custom-scrollbar::-webkit-scrollbar-track {
            background: rgba(0,0,0,0.1);
          }
          .custom-scrollbar::-webkit-scrollbar-thumb {
            background: rgba(255,255,255,0.2);
            border-radius: 3px;
          }
          .custom-scrollbar::-webkit-scrollbar-thumb:hover {
            background: rgba(255,255,255,0.3);
          }
        `}</style>
      )}
    </div>
  );
};

export default CharacterManager;