 $(document).ready(function() {
  "use strict";

    $(".header_bottom_block_right_btn").click(function() {
        $(this).toggleClass("active");
        $(".dropdown").toggleClass("active");
    });

    $(".dropdown .submenu-expand").click(function() {
        $(this).closest("li").toggleClass("show");
        $(this).closest("li").find(".sub-menu").slideToggle();
    });

    $(".map_block_sidebar_group_head").click(function() {
        $(this).parent().toggleClass("open");
        $(this).parent().find(".map_block_sidebar_group_body").slideToggle();
    });

    const $sliderMain = $('.main_home_slider');
    const $counterMain = $('.main_home_nav_count');

    $sliderMain.on('init afterChange', function(event, slick, currentSlide) {
        const current = (currentSlide ? currentSlide : 0) + 1;
        const total = slick.slideCount;

        $counterMain.text(
            `${String(current).padStart(2, '0')} / ${String(total).padStart(2, '0')}`
        );
    });

    $sliderMain.slick({
        slidesToShow: 1,
        slidesToScroll: 1,
        fade: true,
        dots: true,
        appendDots: $('.main_home_nav_dots'),
        prevArrow: $('.main_home_btns_prev'),
        nextArrow: $('.main_home_btns_next')
    });



    if ($(window).width() < 1199) {
        $('.news_list').slick({
            slidesToShow: 3,
            slidesToScroll: 1,
            prevArrow: $('.news_prev'),
            nextArrow: $('.news_next'),
            responsive: [
            {
                breakpoint: 1024,
                    settings: {
                        fade: false,
                        slidesToShow: 2
                    }
                },
                {
                breakpoint: 768,
                    settings: {
                        fade: true,
                        slidesToShow: 1
                    }
                }
            ]
        });
    }

    $('.choice_slider').slick({
        slidesToShow: 5,
        slidesToScroll: 1,
        prevArrow: $('.choice_prev'),
        nextArrow: $('.choice_next'),
        responsive: [
        {
            breakpoint: 1200,
                settings: {
                    slidesToShow: 4
                }
            },
            {
            breakpoint: 1024,
                settings: {
                    slidesToShow: 3
                }
            },
            {
            breakpoint: 767,
                settings: {
                    slidesToShow: 2
                }
            },
            {
            breakpoint: 575,
                settings: {
                    slidesToShow: 2
                }
            }
        ]
    });

    $('.talk_slider').slick({
        slidesToShow: 3,
        slidesToScroll: 1,
        dots: true,
        prevArrow: $('.talk_prev'),
        nextArrow: $('.talk_next'),
        responsive: [
        {
            breakpoint: 1200,
                settings: {
                    slidesToShow: 2
                }
            },
            {
            breakpoint: 767,
                settings: {
                    fade: true,
                    slidesToShow: 1
                }
            }
        ]
    });

    $('.talk_slider_item_body_open').on('click', function () {
        const $text = $(this).siblings('.talk_slider_item_body_text');

        $text.toggleClass('open');
        $(this).closest(".talk_slider_item").toggleClass('active');

        $(this).find('span').text(
            $text.hasClass('open') ? 'Скрыть' : 'Подробнее'
        );
    });

    $(document).on('change', '.form_row_item_label_file input[type="file"]', function () {
        const $input = $(this);
        const $wrapper = $input.closest('.form_row_item_label');

        // удаляем предыдущий блок с файлом, если был
        $wrapper.find('.form_row_item_file_info').remove();

        if (!this.files.length) return;

        const fileName = this.files[0].name;

        const $fileInfo = $('<div class="form_row_item_file_info"></div>');
        const $name = $('<span class="form_row_item_file_name"></span>').text(fileName);
        const $remove = $('<span class="form_row_item_file_remove">&times;</span>');

        $fileInfo.append($name, $remove);
        $wrapper.append($fileInfo);

        $remove.on('click', function () {
            $input.val('');
            $fileInfo.remove();
        });
    });

    $(document).on('change', 'input#politic[type="checkbox"]', function() {
        var $form = $(this).closest('form');
        var $submit = $form.find('.wpcf7-submit');
        if ($(this).is(':checked')) {
            $submit.addClass('active');
        } else {
            $submit.removeClass('active');
        }
    });

    $('input[type="tel"]').inputmask({
        mask: '+7 (999) 999-99-99',
        placeholder: '_',
        showMaskOnHover: false,
        showMaskOnFocus: true,
        clearIncomplete: true // очищает поле, если ввод не завершён, при потере фокуса
    });

    if ($('select').length) {
        $('select').niceSelect();
    }


});
