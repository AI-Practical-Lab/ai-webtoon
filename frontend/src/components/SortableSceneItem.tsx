import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Scene } from '../types';

interface SortableSceneItemProps {
  scene: Scene;
  index: number;
  isSelected: boolean;
  refreshKey: number;
  onClick: (scene: Scene, frameType?: 'first' | 'last') => void;
  onGenerateImages: (scene: Scene) => void;
  onZoom: (scene: Scene) => void;
}

export const SortableSceneItem: React.FC<SortableSceneItemProps> = ({
  scene,
  index,
  isSelected,
  refreshKey,
  onClick,
  onGenerateImages,
  onZoom,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: scene.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 999 : 'auto',
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`relative h-24 min-w-[280px] rounded-lg border-2 overflow-hidden cursor-pointer transition group select-none ${
        isSelected
          ? 'border-blue-500 ring-2 ring-blue-500/20 z-10'
          : 'border-slate-700/50 opacity-60 hover:opacity-100 hover:border-slate-600'
      }`}
    >
      <div className="flex w-full h-full">
        {/* 首帧 */}
        <div 
          className="w-1/2 h-full border-r border-slate-700/50 cursor-pointer hover:opacity-90 transition"
          onClick={() => onClick(scene, 'first')}
        >
          {scene.first_frame_image_url ? (
            <img 
              src={`${scene.first_frame_image_url}${scene.first_frame_image_url.includes('?') ? '&' : '?'}v=${refreshKey}`} 
              className="w-full h-full object-cover" 
              alt="首帧" 
            />
          ) : (
            <div className="w-full h-full bg-slate-800 flex flex-col items-center justify-center text-xs text-slate-600">
              <span>首帧</span>
              <span className="mt-1 text-[8px] text-slate-500">{scene.first_frame_shot_type || '中景'}</span>
            </div>
          )}
        </div>
        {/* 尾帧 */}
        <div 
          className="w-1/2 h-full cursor-pointer hover:opacity-90 transition"
          onClick={() => onClick(scene, 'last')}
        >
          {scene.last_frame_image_url ? (
            <img 
              src={`${scene.last_frame_image_url}${scene.last_frame_image_url.includes('?') ? '&' : '?'}v=${refreshKey}`} 
              className="w-full h-full object-cover" 
              alt="尾帧" 
            />
          ) : (
            <div className="w-full h-full bg-slate-800 flex flex-col items-center justify-center text-xs text-slate-600">
              <span>尾帧</span>
              <span className="mt-1 text-[8px] text-slate-500">{scene.last_frame_shot_type || '中景'}</span>
            </div>
          )}
        </div>
      </div>
      
      {/* Overlay Info */}
      <div className="absolute bottom-0 left-0 right-0 bg-black/60 backdrop-blur-[2px] px-2 py-1 flex flex-col pointer-events-none">
        <div className="flex justify-between items-center">
          <span className="text-[10px] text-white font-mono">#{index + 1}</span>
          <span className="text-[10px] text-slate-300 font-mono">{scene.shot_duration || 5}s</span>
        </div>
        <div className="mt-1 flex justify-between text-[8px] text-slate-300">
          <span>{scene.first_frame_shot_type || '中景'}</span>
          <span>{scene.last_frame_shot_type || '中景'}</span>
        </div>
      </div>
      
      {/* Generate Images Button */}
      <div className="absolute top-1 right-1 z-20 flex gap-1">
        <button
          className="px-2 py-1 bg-blue-600 text-white text-[10px] rounded hover:bg-blue-500 transition opacity-0 group-hover:opacity-100"
          onClick={() => onGenerateImages(scene)}
          onPointerDown={(e) => e.stopPropagation()}
        >
          生成图像
        </button>
        <button
          className="px-2 py-1 bg-purple-600 text-white text-[10px] rounded hover:bg-purple-500 transition opacity-0 group-hover:opacity-100"
          onClick={() => onZoom(scene)}
          onPointerDown={(e) => e.stopPropagation()}
        >
          编辑
        </button>
      </div>


    </div>
  );
};
