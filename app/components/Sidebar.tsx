'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';

interface SidebarProps {
  collapsed: boolean;
  setCollapsed: (value: boolean) => void;
  menuItems: { id: string; icon: string; label: string }[];
  activeModule: string;
  setActiveModule: (id: string) => void;
}

export default function Sidebar({
  collapsed,
  setCollapsed,
  menuItems,
  activeModule,
  setActiveModule,
}: SidebarProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    if (!isMobile) setMobileOpen(false);
  }, [isMobile]);

  const handleNav = (id: string) => {
    setActiveModule(id);
    setMobileOpen(false);
  };

  return (
    <>
      {isMobile && (
        <button
          type="button"
          className="sidebar-mobile-toggle"
          onClick={() => setMobileOpen(true)}
          aria-label="Abrir navegação"
          aria-expanded={mobileOpen}
        >
          <span aria-hidden="true">Menu</span>
        </button>
      )}

      {isMobile && mobileOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          onClick={() => setMobileOpen(false)}
          aria-label="Fechar navegação"
        />
      )}

      <aside
        className={`app-sidebar${collapsed ? ' app-sidebar--collapsed' : ''}${isMobile && mobileOpen ? ' app-sidebar--open' : ''}`}
        aria-label="Navegação principal"
      >
        <div className="sidebar-brand">
          <span className="sidebar-brand-mark" aria-hidden="true">
            <Image
              src="/continental-mark.png"
              alt=""
              width={32}
              height={32}
              priority
            />
          </span>
          {(!collapsed || isMobile) && (
            <span className="sidebar-brand-name">Continental</span>
          )}
          {!isMobile && (
            <button
              type="button"
              className="sidebar-collapse-toggle"
              onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? 'Expandir navegação' : 'Recolher navegação'}
              aria-expanded={!collapsed}
            >
              <span aria-hidden="true">{collapsed ? '+' : '-'}</span>
            </button>
          )}
          {isMobile && (
            <button
              type="button"
              className="sidebar-collapse-toggle"
              onClick={() => setMobileOpen(false)}
              aria-label="Fechar navegação"
            >
              <span aria-hidden="true">x</span>
            </button>
          )}
        </div>

        <nav className="sidebar-nav">
          {menuItems.map((item) => {
            const active = activeModule === item.id;
            return (
              <button
                type="button"
                key={item.id}
                className={`sidebar-nav-item${active ? ' sidebar-nav-item--active' : ''}`}
                onClick={() => handleNav(item.id)}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
              >
                <i className={`fas ${item.icon}`} aria-hidden="true" />
                {(!collapsed || isMobile) && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
